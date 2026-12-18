
# SpareLink AI – Member 3

AI Image Recognition and Smart Spare Part Matching
for the SpareLink Hackathon Project.

## Features

- AI-based spare part image recognition using CLIP.
- Image upload through FastAPI.
- Spare part category prediction.
- Smart inventory matching.
- Part number matching.
- Stock availability checking.
- Supplier information in matching results.

## Technologies Used

- Python
- PyTorch
- Hugging Face Transformers
- CLIP
- FastAPI
- Pillow
- Uvicorn

## Installation

Clone the repository:

```bash
git clone YOUR_REPOSITORY_URL
```

Install dependencies:

```bash
pip install -r requirements.txt
```

## Run the application

```bash
uvicorn main:app --reload --port 8000
```

Open API documentation:

http://127.0.0.1:8000/docs

## API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | / | Home |
| GET | /health | Health check |
| POST | /api/image-search | AI image search |
| POST | /api/match-parts | Smart matching |

## Project Role

Member 3 – AI & Smart Search Developer

## Project

SpareLink – Industrial Spare Parts Discovery Platform
