import os
import time
import threading
from flask import Blueprint, request, jsonify
import logging
import base64
import io
from PIL import Image, ImageDraw, ImageFont, ImageOps
import gc

# Initialize logger
logger = logging.getLogger(__name__)

model_bp = Blueprint('model', __name__)

MODEL_DIR = os.path.join(os.path.dirname(__file__), 'models')
IT2_FILE = 'IT2_model_epoch_300.pth'
IT3_FILE = 'IT3_model_epoch_260.pth'
INPUT_SIZE = 512

# PyTorch is optional to install, but nothing is predicted without it.
torch_available = False
try:
    import torch
    import torchvision.models as models
    from torchvision import transforms
    from torchvision.ops import nms
    torch_available = True
    logger.info(f"PyTorch {torch.__version__} imported")
except ImportError as e:
    logger.warning(f"PyTorch is not available: {e}")

# Class dictionaries for IT2 and IT3 models
classes_it2 = {
    'Cardiomegaly': 1,
    'Pleural thickening': 2,
    'Pulmonary fibrosis': 3,
    'Pleural effusion': 4,
    'Nodule/Mass': 5,
    'Infiltration': 6,
    'Consolidation': 7,
    'Atelectasis': 8,
    'Pneumothorax': 9
}

classes_it3 = {
    'Cardiomegaly': 1,
    'Pleural thickening': 2,
    'Pulmonary fibrosis': 3,
    'Pleural effusion': 4,
    'Nodule/Mass': 5,
    'Infiltration': 6,
}

# Define sets for easy filtering
common_classes = set(classes_it3.keys())
it2_only_classes = set(classes_it2.keys()) - common_classes

# Reverse mapping
classes_it2_reverse = {v: k for k, v in classes_it2.items()}
classes_it3_reverse = {v: k for k, v in classes_it3.items()}

transform = None
if torch_available:
    transform = transforms.Compose([
        transforms.Resize((INPUT_SIZE, INPUT_SIZE)),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225])
    ])

model_it2 = None  # IT2 model with 9 classes
model_it3 = None  # IT3 model with 6 classes
model_load_error = None
model_load_lock = threading.Lock()

# Box colours for the annotated image
class_colors = {
    'Cardiomegaly': (239, 68, 68),          # Red #ef4444
    'Pleural thickening': (139, 92, 246),   # Purple #8b5cf6
    'Pulmonary fibrosis': (236, 72, 153),   # Pink #ec4899
    'Pleural effusion': (245, 158, 11),     # Orange/Amber #f59e0b  
    'Nodule/Mass': (59, 130, 246),          # Blue #3b82f6
    'Infiltration': (16, 185, 129),         # Green #10b981
    'Consolidation': (14, 165, 233),        # Sky Blue #0ea5e9
    'Atelectasis': (249, 115, 22),          # Orange #f97316
    'Pneumothorax': (168, 85, 247),         # Violet #a855f7
    'default': (59, 130, 246)               # Default Blue #3b82f6
}

def unavailable_reason():
    """Why predictions cannot run, or None when the models can be used."""
    if not torch_available:
        return "PyTorch is not installed. Install server/requirements.local.txt."
    missing = [name for name in (IT2_FILE, IT3_FILE) if not os.path.exists(os.path.join(MODEL_DIR, name))]
    if missing:
        return "Missing model files in server/models: " + ", ".join(missing)
    return model_load_error


def load_specific_model(model_filename, model_identifier):
    """Load one trained model file, or return None if it cannot be loaded."""
    model_path = os.path.join(MODEL_DIR, model_filename)
    try:
        logger.info(f"Loading {model_identifier} weights from {model_path}")
        model = models.detection.ssd300_vgg16(weights=None)
        state_dict = torch.load(model_path, map_location=torch.device('cpu'))
        model.load_state_dict(state_dict)
        del state_dict
        gc.collect()
        model.eval()
        return model
    except Exception as e:
        logger.critical(f"Failed to load {model_identifier} model: {e}", exc_info=True)
        return None


def get_model():
    """Return the (IT2, IT3) models, loading them once, or (None, None) if unavailable."""
    global model_it2, model_it3, model_load_error

    with model_load_lock:
        if model_it2 is not None and model_it3 is not None:
            return model_it2, model_it3
        if not torch_available or not all(
                os.path.exists(os.path.join(MODEL_DIR, name)) for name in (IT2_FILE, IT3_FILE)):
            return None, None

        it2 = load_specific_model(IT2_FILE, 'IT2')
        it3 = load_specific_model(IT3_FILE, 'IT3')
        if it2 is None or it3 is None:
            model_load_error = "The model files could not be loaded. See the server log."
            return None, None

        model_it2, model_it3, model_load_error = it2, it3, None
        return model_it2, model_it3


def apply_nms(predictions, iou_threshold=0.5):
    """
    Applies Non-Maximum Suppression (NMS) to the predictions.
    Returns filtered predictions.
    """
    boxes = predictions[0]['boxes']
    scores = predictions[0]['scores']
    labels = predictions[0]['labels']

    # Apply NMS
    keep = nms(boxes, scores, iou_threshold)

    # Filter results based on NMS
    filtered_boxes = boxes[keep]
    filtered_scores = scores[keep]
    filtered_labels = labels[keep]

    return {
        'boxes': filtered_boxes,
        'scores': filtered_scores,
        'labels': filtered_labels
    }

def predict(input_tensor):
    """Run both models and merge their predictions. Errors are raised, never hidden."""
    model_it2, model_it3 = get_model()

    with torch_no_grad():
        # IT3 covers the six common classes, IT2 the three additional ones.
        raw_predictions_it3 = model_it3(input_tensor)
        raw_predictions_it2 = model_it2(input_tensor)

    return merge_model_predictions(
        apply_nms(raw_predictions_it2, iou_threshold=0.5),
        apply_nms(raw_predictions_it3, iou_threshold=0.5),
    )

def merge_model_predictions(predictions_it2, predictions_it3):
    """
    Merge predictions from both models:
    - Use IT3 predictions for the 6 common classes
    - Use IT2 predictions for the 3 additional classes
    """
    combined_results = []
    
    # Process IT3 predictions (higher priority for the 6 classes)
    it3_class_boxes = {}
    for i, box in enumerate(predictions_it3['boxes']):
        class_id = predictions_it3['labels'][i].item() if hasattr(predictions_it3['labels'][i], 'item') else predictions_it3['labels'][i]
        score = predictions_it3['scores'][i].item() if hasattr(predictions_it3['scores'][i], 'item') else predictions_it3['scores'][i]
        box_coords = box.tolist() if hasattr(box, 'tolist') else box
        
        # Use a confidence threshold
        if score < 0.01:
            continue
        
        # If the class is not in the dictionary or the current score is higher, update
        if class_id not in it3_class_boxes or it3_class_boxes[class_id]['score'] < score:
            it3_class_boxes[class_id] = {
                'box': box_coords,
                'score': score
            }
    
    # Process IT2 predictions (only for the 3 additional classes)
    it2_class_boxes = {}
    for i, box in enumerate(predictions_it2['boxes']):
        class_id = predictions_it2['labels'][i].item() if hasattr(predictions_it2['labels'][i], 'item') else predictions_it2['labels'][i]
        score = predictions_it2['scores'][i].item() if hasattr(predictions_it2['scores'][i], 'item') else predictions_it2['scores'][i]
        box_coords = box.tolist() if hasattr(box, 'tolist') else box
        
        # Only include predictions for classes 7, 8, 9 (the 3 additional classes)
        if class_id in [7, 8, 9]:
            # Use a confidence threshold
            if score < 0.01:
                continue
            
            # If the class is not in the dictionary or the current score is higher, update
            if class_id not in it2_class_boxes or it2_class_boxes[class_id]['score'] < score:
                it2_class_boxes[class_id] = {
                    'box': box_coords,
                    'score': score
                }
    
    # First, add the IT3 predictions for the 6 common classes
    for class_id, data in it3_class_boxes.items():
        try:
            x1, y1, x2, y2 = data['box']
            class_name = classes_it3_reverse.get(class_id, f"Unknown-{class_id}")  # Get class name
            
            # Skip background class (class_id=0)
            if class_id == 0:
                continue
                
            # Add prediction
            combined_results.append({
                'boxes': [x1, y1, x2, y2],
                'label': class_name,
                'score': data['score']
            })
            logger.info(f"IT3 Class: {class_name}, Confidence: {data['score']:.4f}, Bounding Box: ({x1:.2f}, {y1:.2f}, {x2:.2f}, {y2:.2f})")
        except Exception as e:
            logger.error(f"Error processing IT3 prediction for class {class_id}: {str(e)}")
    
    # Then, add the IT2 predictions for the 3 additional classes
    for class_id, data in it2_class_boxes.items():
        try:
            x1, y1, x2, y2 = data['box']
            class_name = classes_it2_reverse.get(class_id, f"Unknown-{class_id}")  # Get class name
            
            # Skip background class (class_id=0)
            if class_id == 0:
                continue
                
            # Add prediction
            combined_results.append({
                'boxes': [x1, y1, x2, y2],
                'label': class_name,
                'score': data['score']
            })
            logger.info(f"IT2 Class: {class_name}, Confidence: {data['score']:.4f}, Bounding Box: ({x1:.2f}, {y1:.2f}, {x2:.2f}, {y2:.2f})")
        except Exception as e:
            logger.error(f"Error processing IT2 prediction for class {class_id}: {str(e)}")
    
    return combined_results

def torch_no_grad():
    """Disable gradient calculation during inference."""
    return torch.no_grad()

def draw_predictions_on_image(image, predictions):
    """Draw bounding boxes and labels directly on the image"""
    draw = ImageDraw.Draw(image)
    
    # Try to use a nice font, fall back to default if not available
    try:
        # For Windows
        font = ImageFont.truetype("arial.ttf", 16)
    except IOError:
        try:
            # For Linux
            font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 16)
        except IOError:
            # Fallback
            font = ImageFont.load_default()
    
    # Draw each prediction box and label
    for pred in predictions:
        box = pred['boxes']
        label = pred['label']
        score = pred['score']
        
        # Get color for this class, or use default
        color = class_colors.get(label, class_colors['default'])
        
        # Convert coordinates to integers
        x1, y1, x2, y2 = [int(coord) for coord in box]
        
        # Draw rectangle with a 3-pixel width
        for i in range(3):
            draw.rectangle([x1-i, y1-i, x2+i, y2+i], outline=color)
        
        # Create label text with confidence percentage
        label_text = f"{label}: {int(score * 100)}%"
        
        # Draw label background
        text_w, text_h = draw.textsize(label_text, font=font) if hasattr(draw, 'textsize') else (len(label_text) * 7, 20)  # Estimate size if textsize not available
        draw.rectangle([x1, y1 - text_h - 4, x1 + text_w + 4, y1], fill=color)
        
        # Draw label text in white
        draw.text((x1 + 2, y1 - text_h - 2), label_text, fill=(255, 255, 255), font=font)
    
    return image

def predict_it2_only(input_tensor):
    """Predictions from the nine-class IT2 model alone."""
    model_it2, _ = get_model()
    with torch_no_grad():
        raw_predictions = model_it2(input_tensor)
    filtered = apply_nms(raw_predictions, iou_threshold=0.5)

    predictions = []
    for i in range(len(filtered['boxes'])):
        score = filtered['scores'][i].item()
        label_id = filtered['labels'][i].item()
        # Skip low confidence and background detections
        if score < 0.3 or label_id == 0:
            continue
        predictions.append({
            'boxes': filtered['boxes'][i].tolist(),
            'score': score,
            'label': classes_it2_reverse.get(label_id, f"Unknown-{label_id}"),
        })
    return predictions


def png_data_url(image):
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode('utf-8')


@model_bp.route('/predict', methods=['POST'])
def predict_image():
    start_time = time.time()

    file = request.files.get('image')
    if file is None or file.filename == '':
        return jsonify({'error': 'No image file provided'}), 400

    model_it2, model_it3 = get_model()
    if model_it2 is None or model_it3 is None:
        return jsonify({'error': unavailable_reason() or 'The models are not available.'}), 503

    try:
        image = Image.open(io.BytesIO(file.read())).convert('RGB')
    except (OSError, ValueError, Image.DecompressionBombError) as e:
        logger.warning(f"Unreadable image: {e}")
        return jsonify({'error': 'Could not read the image file.'}), 400

    model_type = request.form.get('model_type', 'combined').lower()

    try:
        # Fit into the square the boxes refer to, keeping the image's proportions.
        image = ImageOps.pad(image, (INPUT_SIZE, INPUT_SIZE), color="black")
        image_tensor = transform(image).unsqueeze(0)

        run = predict_it2_only if model_type == 'it2' else predict
        predictions = run(image_tensor)

        clean_data_url = png_data_url(image)
        response_data = {
            "predictions": predictions,
            "clean_image": clean_data_url,
            "annotated_image": clean_data_url,
            "image_size": {"width": INPUT_SIZE, "height": INPUT_SIZE},
            "model_used": model_type,
        }
        if predictions:
            response_data["annotated_image"] = png_data_url(draw_predictions_on_image(image.copy(), predictions))
        else:
            response_data["message"] = "No abnormalities detected with confidence above threshold"

        logger.info(f"Total processing time: {time.time() - start_time:.2f} seconds")
        return jsonify(response_data)
    except Exception as e:
        logger.error(f"Prediction error: {e}", exc_info=True)
        return jsonify({'error': 'Prediction failed. See the server log.'}), 500


@model_bp.route('/model-status', methods=['GET'])
def model_status():
    """Say whether the trained models are ready, and why not if they are not."""
    loaded = model_it2 is not None and model_it3 is not None
    return jsonify({
        "status": "ready" if loaded else "unavailable",
        "reason": None if loaded else unavailable_reason(),
        "pytorch_available": torch_available,
        "models": {
            "IT2": {"loaded": model_it2 is not None, "classes": list(classes_it2)},
            "IT3": {"loaded": model_it3 is not None, "classes": list(classes_it3)},
        },
    })


@model_bp.route('/loading-status', methods=['GET'])
def loading_status():
    """Uptime, memory and which model files are present."""
    response = {
        "server_uptime": time.time() - server_start_time,
        "model_status": "loaded" if model_it2 is not None and model_it3 is not None else "not_loaded",
        "torch_available": torch_available,
        "model_files": [name for name in (IT2_FILE, IT3_FILE) if os.path.exists(os.path.join(MODEL_DIR, name))],
    }
    try:
        import psutil
        response["memory_use_mb"] = psutil.Process(os.getpid()).memory_info().rss / (1024 * 1024)
    except ImportError:
        pass
    return jsonify(response)


# Track server start time
server_start_time = time.time()

# Load the models at startup when they are present
get_model()
