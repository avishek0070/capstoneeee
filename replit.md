# Punjab Crop Yield Dashboard API

## Overview
A FastAPI backend service for a Punjab crop-yield dashboard with pre-trained ML models for predicting yields of rice, wheat, maize, and barley. The system provides JWT-based authentication, agricultural data endpoints (MSP prices, fertilizer trends, district metadata), and ML-powered crop yield predictions.

**Date Created:** November 16, 2025  
**Status:** Functional MVP - All core endpoints operational

## Recent Changes (November 16, 2025)
- Created complete project structure with models, data, and config directories
- Implemented JWT authentication system with SQLAlchemy and SQLite
- Built 10 FastAPI endpoints (3 public, 2 auth, 4 protected predictions)
- Fixed dependency compatibility: scikit-learn pinned to 1.6.1, bcrypt downgraded to 4.0.1
- Retrained rice model with correct features from actual CSV data
- Configured workflow to run FastAPI server on port 5000
- All endpoints tested and verified working

## Project Architecture

### Tech Stack
- **Framework:** FastAPI with uvicorn
- **Database:** SQLite with SQLAlchemy ORM
- **Authentication:** JWT tokens (python-jose) + bcrypt password hashing (passlib)
- **ML:** scikit-learn 1.6.1 (LinearRegression models)
- **Data:** pandas, numpy for data processing

### Directory Structure
```
.
├── main.py                           # FastAPI application with all endpoints
├── auth.py                           # JWT token creation/validation, password hashing
├── db.py                             # SQLAlchemy database models and session
├── models/                           # ML model pickle files and metadata
│   ├── rice_model.pkl
│   ├── wheat_model.pkl
│   ├── maize_model.pkl
│   ├── barley_model.pkl
│   ├── rice_metadata.json
│   ├── wheat_metadata.json
│   ├── maize_metadata.json
│   └── barley_metadata.json
├── data/                             # CSV datasets
│   ├── master_rice_wheat_data.csv   # District-level rice/wheat data (2011-2024)
│   └── icrisat_16.csv               # Fertilizer consumption data (2006-2017)
├── config/                           # Configuration JSON files
│   ├── districts.json               # Punjab district coordinates
│   └── msp.json                     # Minimum Support Prices by crop/year
└── users.db                         # SQLite database (auto-created)
```

### API Endpoints

#### Public Endpoints
- `GET /health` - Health check
- `GET /districts` - List of Punjab districts with coordinates
- `GET /msp/{crop}?year=<year>` - Minimum Support Price for crop (paddy, wheat, maize, barley)
- `GET /fertilizer/trend` - Fertilizer consumption trend (2006-2017)

#### Authentication Endpoints
- `POST /auth/signup` - Create new user account
- `POST /auth/login` - Login and receive JWT token

#### Protected Prediction Endpoints (Require JWT Bearer Token)
- `POST /predict/rice` - Rice yield prediction
- `POST /predict/wheat` - Wheat yield prediction
- `POST /predict/maize` - Maize yield prediction
- `POST /predict/barley` - Barley yield prediction

## Key Design Decisions

### Data Filtering
- All predictions use data from **2011-2024** per specification
- Fertilizer trend data spans 2006-2017 from ICRISAT dataset

### Authentication Flow
1. User signs up with name, email, password
2. Password is hashed with bcrypt (via passlib)
3. Login returns JWT token (expires in 60 minutes)
4. Protected endpoints require `Authorization: Bearer <token>` header

### ML Models
- **Rice Model:** Uses TOTAL KHARIF CONSUMPTION, Tmean_7/8/9, JULY/AUGUST RAINFALL
  - Retrained on 2025-11-16 with 154 samples, R² = 0.2226
- **Wheat Model:** Uses engineered features (Heat_Intensity_Mar, Late_Water, Fertilizer_Uptake)
  - Feature engineering done in prediction endpoint
- **Maize/Barley Models:** Accept explicit feature values in request body

### Critical Dependencies
- **scikit-learn==1.6.1** - Models were pickled with this version, newer versions break unpickling
- **bcrypt==4.0.1** - Compatible with passlib 1.7.4 (newer versions cause AttributeError)

## Environment Variables
- `SESSION_SECRET` - Secret key for JWT token signing (auto-generated if not set)

## Workflow Configuration
- **Name:** fastapi-server
- **Command:** `uvicorn main:app --host 0.0.0.0 --port 5000`
- **Port:** 5000 (webview)
- **Status:** Running

## Testing Examples

### Health Check
```bash
curl http://localhost:5000/health
```

### Get Districts
```bash
curl http://localhost:5000/districts
```

### Get MSP
```bash
curl http://localhost:5000/msp/paddy?year=2023-2024
```

### Sign Up
```bash
curl -X POST http://localhost:5000/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"name":"Test User","email":"test@example.com","password":"password123"}'
```

### Login
```bash
curl -X POST http://localhost:5000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password123"}'
```

### Rice Prediction (with JWT)
```bash
TOKEN="your_jwt_token_here"
curl -X POST http://localhost:5000/predict/rice \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"district":"Amritsar","area":1000,"year":2024}'
```

## Known Limitations
1. LSP shows type-checking warnings in main.py (non-critical, server runs fine)
2. Wheat prediction requires NDVI_mean which doesn't exist in CSV (defaults to 1.0)
3. Rice model has modest R² (0.2226) - acceptable for MVP but could be improved
4. Fertilizer data only goes to 2017 - extrapolation logic for recent years not implemented

## Future Improvements
- Add more sophisticated feature engineering for wheat predictions
- Improve rice model accuracy with additional features
- Implement data validation for prediction inputs
- Add rate limiting and API key management
- Create frontend dashboard
- Add more detailed error messages
- Implement model versioning and A/B testing
