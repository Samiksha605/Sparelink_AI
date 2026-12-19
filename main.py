
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from transformers import pipeline
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel
from typing import List, Optional
import io
import json
import re

app = FastAPI(title="SpareLink AI Service")

# Allow your React frontend to connect
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Restrict this before production
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Load pretrained CLIP model
print("Loading AI model...")

classifier = pipeline(
    task="zero-shot-image-classification",
    model="openai/clip-vit-base-patch32"
)

print("SpareLink AI is ready!")

# Spare part categories
CATEGORIES = [
    "industrial ball bearing",
    "roller bearing",
    "electric motor",
    "industrial gear",
    "toothed gear wheel",
    "belt pulley",
    "hydraulic pump",
    "industrial valve",
    "industrial oil seal",
    "toothed timing belt",
    "pneumatic solenoid valve",
    "inductive proximity sensor",
    "sprocket",
    "shaft",
    "coupling",
    "industrial bolt",
    "gearbox",
    "fan",
    "electrical switch",
    "industrial sensor"
]

@app.get("/")
def home():
    return {
        "message": "SpareLink AI Service is running"
    }

@app.get("/health")
def health():
    return {
        "status": "healthy",
        "model": "CLIP"
    }

def match_inventory(category, inventory):
    results = []

    for part in inventory:
        name = str(part.get("name", "")).lower()
        part_category = str(
            part.get("category", "")
        ).lower()

        stock = int(part.get("quantity", 0))

        if stock <= 0:
            continue

        # Category/name matching
        search_text = name + " " + part_category
        predicted = category.lower()

        keywords = predicted.split()

        matching_words = sum(
            1 for word in keywords
            if word in search_text
        )

        if matching_words == 0:
            continue

        # Basic category match score
        score = round(
            matching_words / len(keywords) * 100
        )

        results.append({
            "id": part.get("id"),
            "name": part.get("name"),
            "partNumber": part.get("partNumber"),
            "category": part.get("category"),
            "quantity": stock,
            "price": part.get("price"),
            "seller": part.get("seller"),
            "location": part.get("location"),
            "similarity": score
        })

    results.sort(
        key=lambda x: x["similarity"],
        reverse=True
    )

    return results

@app.post("/api/image-search")
async def image_search(
    image: UploadFile = File(...),
    inventory: str = Form("[]")
):
    # Validate image
    if image.content_type not in [
        "image/jpeg",
        "image/png",
        "image/webp"
    ]:
        raise HTTPException(
            status_code=400,
            detail="Upload a JPG, PNG or WEBP image."
        )

    try:
        image_bytes = await image.read()

        if len(image_bytes) > 5 * 1024 * 1024:
            raise HTTPException(
                status_code=413,
                detail="Image must be smaller than 5 MB."
            )

        picture = Image.open(
            io.BytesIO(image_bytes)
        ).convert("RGB")

    except UnidentifiedImageError:
        raise HTTPException(
            status_code=400,
            detail="Invalid image file."
        )

    try:
        inventory_data = json.loads(inventory)

        if not isinstance(inventory_data, list):
            raise ValueError("Inventory must be a list.")

    except (json.JSONDecodeError, ValueError):
        raise HTTPException(
            status_code=400,
            detail="Invalid inventory JSON."
        )

    # AI image classification
    predictions = classifier(
        picture,
        candidate_labels=CATEGORIES
    )

    best_prediction = predictions[0]

    predicted_category = best_prediction["label"]
    confidence = round(
        best_prediction["score"] * 100, 2
    )

    # Match the predicted category with inventory
    matches = match_inventory(
        predicted_category,
        inventory_data
    )

    return {
        "success": True,
        "identifiedPart": predicted_category,
        "confidence": confidence,
        "predictions": [
            {
                "category": item["label"],
                "confidence": round(
                    item["score"] * 100, 2
                )
            }
            for item in predictions[:5]
        ],
        "results": matches
    }

# Smart matching request model
class MatchRequest(BaseModel):
    partName: str
    partNumber: Optional[str] = None
    category: Optional[str] = None
    quantity: int = 1
    urgency: str = "Normal"
    inventory: List[dict] = []

@app.post("/api/match-parts")
def smart_matching(request: MatchRequest):

    results = []

    for part in request.inventory:

        available = int(part.get("quantity", 0))

        if available <= 0:
            continue

        name = str(part.get("name", ""))
        number = str(part.get("partNumber", ""))
        category = str(part.get("category", ""))

        score = 0

        # Exact part number match
        if (
            request.partNumber
            and request.partNumber.strip().lower()
            == number.strip().lower()
        ):
            score += 60

        # Part name match
        if request.partName.lower() in name.lower():
            score += 25
        elif name.lower() in request.partName.lower():
            score += 15

        # Category match
        if (
            request.category
            and request.category.lower()
            == category.lower()
        ):
            score += 15

        # Do not treat insufficient stock as fulfilling
        # the complete quantity requested
        if available >= request.quantity:
            score += 10

        if score > 0:
            results.append({
                "id": part.get("id"),
                "name": name,
                "partNumber": number,
                "category": category,
                "quantity": available,
                "price": part.get("price"),
                "seller": part.get("seller"),
                "location": part.get("location"),
                "matchScore": min(score, 100),
                "stockSufficient": (
                    available >= request.quantity
                )
            })

    results.sort(
        key=lambda x: (
            x["stockSufficient"],
            x["matchScore"]
        ),
        reverse=True
    )

    return {
        "success": True,
        "requestedPart": request.partName,
        "urgency": request.urgency,
        "matches": results
    }