# CXRaide

A research demo for marking up chest X-rays and showing where abnormalities might be. It is not for diagnosis.

## Language

**Simulated finding**:
A made-up abnormality and location, shown to illustrate the workflow. It says nothing about the image.
_Avoid_: AI result, demo prediction, mock prediction

**Model prediction**:
An abnormality and location produced by a trained model that analyzed the image. It is never a **Simulated finding**.
_Avoid_: AI result, detection

**Annotation**:
A labelled box that a person draws on an image. The person need not be a radiologist.
_Avoid_: Expert annotation, expert box
