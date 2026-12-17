

from transformers import pipeline
from PIL import Image
from pathlib import Path

print("Loading CLIP model...")

model = pipeline(
    "zero-shot-image-classification",
    model="openai/clip-vit-base-patch32"
)

print("CLIP model loaded successfully!")

# Get image path
image_path = input("\nEnter your image path: ").strip().strip('"')

# Check whether image exists
if not Path(image_path).is_file():
    print("\nERROR: Image not found!")
    print("Please check your image path.")
    exit()

try:
    # Open image
    image = Image.open(image_path).convert("RGB")

    print("\nImage loaded successfully!")
    print("Analyzing image...")

    categories = [
        "industrial ball bearing",
        "roller bearing",
        "electric motor",
        "industrial gear",
        "belt pulley",
        "hydraulic pump",
        "industrial valve",
        "sprocket",
        "shaft",
        "coupling",
        "industrial fan",
        "industrial sensor"
    ]

    results = model(
        image,
        candidate_labels=categories
    )

    print("\n===== AI IDENTIFICATION RESULTS =====")

    for result in results[:5]:
        print(
            result["label"],
            "->",
            round(result["score"] * 100, 2),
            "%"
        )

    print("\nImage identification completed!")

except Exception as e:
    print("\nERROR:", e)
