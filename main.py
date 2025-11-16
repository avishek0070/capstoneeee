from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session
from datetime import timedelta
import json
import joblib
import pandas as pd
import numpy as np
from typing import Optional

from db import get_db, User
from auth import (
    hash_password,
    verify_password,
    create_access_token,
    get_current_user,
    ACCESS_TOKEN_EXPIRE_MINUTES
)

app = FastAPI(title="Punjab Crop Yield Dashboard API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

rice_model = None
wheat_model = None
maize_model = None
barley_model = None

rice_metadata = None
wheat_metadata = None
maize_metadata = None
barley_metadata = None

df_rw = None
df_icrisat = None
districts_data = None
msp_data = None

@app.on_event("startup")
async def load_models_and_data():
    global rice_model, wheat_model, maize_model, barley_model
    global rice_metadata, wheat_metadata, maize_metadata, barley_metadata
    global df_rw, df_icrisat, districts_data, msp_data
    
    rice_model = joblib.load("models/rice_model.pkl")
    wheat_model = joblib.load("models/wheat_model.pkl")
    maize_model = joblib.load("models/maize_model.pkl")
    barley_model = joblib.load("models/barley_model.pkl")
    
    with open("models/rice_metadata.json", "r") as f:
        rice_metadata = json.load(f)
    with open("models/wheat_metadata.json", "r") as f:
        wheat_metadata = json.load(f)
    with open("models/maize_metadata.json", "r") as f:
        maize_metadata = json.load(f)
    with open("models/barley_metadata.json", "r") as f:
        barley_metadata = json.load(f)
    
    df_rw = pd.read_csv("data/master_rice_wheat_data.csv")
    df_icrisat = pd.read_csv("data/icrisat_16.csv")
    
    with open("config/districts.json", "r") as f:
        districts_data = json.load(f)
    with open("config/msp.json", "r") as f:
        msp_data = json.load(f)

class SignupRequest(BaseModel):
    name: str
    email: EmailStr
    password: str

class LoginRequest(BaseModel):
    email: EmailStr
    password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    user: dict

class RicePredictionRequest(BaseModel):
    district: str
    area: float
    year: Optional[int] = None

class WheatPredictionRequest(BaseModel):
    district: str
    area: float
    year: Optional[int] = None

class MaizePredictionRequest(BaseModel):
    maize_area: float
    maize_harvest_price: float
    rain_x_irrigation_maize: float
    soil_type_primary: str
    dist_name: str
    year: str

class BarleyPredictionRequest(BaseModel):
    barley_area: float
    barley_harvest_price: float
    rain_x_irrigation_barley: float
    soil_type_primary: str
    dist_name: str
    year: str

@app.get("/health")
def health_check():
    return {"status": "ok"}

@app.post("/auth/signup")
def signup(request: SignupRequest, db: Session = Depends(get_db)):
    existing_user = db.query(User).filter(User.email == request.email).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )
    
    hashed_password = hash_password(request.password)
    new_user = User(
        name=request.name,
        email=request.email,
        password_hash=hashed_password
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    
    return {
        "id": new_user.id,
        "name": new_user.name,
        "email": new_user.email
    }

@app.post("/auth/login", response_model=TokenResponse)
def login(request: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == request.email).first()
    if not user or not verify_password(request.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password"
        )
    
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user.email}, expires_delta=access_token_expires
    )
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "name": user.name,
            "email": user.email
        }
    }

@app.get("/districts")
def get_districts():
    return districts_data

@app.get("/msp/{crop}")
def get_msp(crop: str, year: Optional[str] = None):
    if crop not in msp_data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Crop '{crop}' not found. Available crops: {list(msp_data.keys())}"
        )
    
    crop_msp = msp_data[crop]
    
    if year is None:
        return crop_msp[-1]
    
    for entry in crop_msp:
        if entry["year"] == year:
            return entry
    
    years = [entry["year"] for entry in crop_msp]
    available_years = sorted([y for y in years if y < year], reverse=True) if year else []
    
    if available_years:
        for entry in crop_msp:
            if entry["year"] == available_years[0]:
                return {
                    **entry,
                    "note": f"Year {year} not found, returning closest previous year {available_years[0]}"
                }
    
    return crop_msp[-1]

@app.get("/fertilizer/trend")
def get_fertilizer_trend():
    df_filtered = df_icrisat[(df_icrisat['Year'] >= 2006) & (df_icrisat['Year'] <= 2017)]
    
    yearly_trend = df_filtered.groupby('Year')['TOTAL CONSUMPTION (tons)'].sum().reset_index()
    
    trend_data = []
    for _, row in yearly_trend.iterrows():
        trend_data.append({
            "year": int(row['Year']),
            "value": float(row['TOTAL CONSUMPTION (tons)'])
        })
    
    return {
        "data": trend_data,
        "note": "Fertilizer consumption trend for Punjab (2006-2017). For years beyond 2017, usage is assumed to be the average of last 3 observed years."
    }

@app.post("/predict/rice")
def predict_rice(
    request: RicePredictionRequest,
    current_user: User = Depends(get_current_user)
):
    df_filtered = df_rw[df_rw['Year'] >= 2011].copy()
    
    district_data = df_filtered[df_filtered['District'] == request.district]
    if district_data.empty:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"District '{request.district}' not found in data"
        )
    
    if request.year:
        year_data = district_data[district_data['Year'] == request.year]
        if year_data.empty:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Year {request.year} not found for district {request.district}"
            )
        year_used = request.year
    else:
        year_data = district_data[district_data['Year'] <= 2024].sort_values('Year', ascending=False).head(1)
        year_used = int(year_data['Year'].values[0])
    
    feature_names = rice_metadata['feature_names']
    
    X_row = year_data[feature_names].iloc[0:1]
    
    predicted_yield = float(rice_model.predict(X_row)[0])
    
    total_production = predicted_yield * request.area
    
    return {
        "district": request.district,
        "year_used": year_used,
        "predicted_yield_kg_per_ha": round(predicted_yield, 2),
        "area_ha": request.area,
        "total_production_kg": round(total_production, 2)
    }

@app.post("/predict/wheat")
def predict_wheat(
    request: WheatPredictionRequest,
    current_user: User = Depends(get_current_user)
):
    df_filtered = df_rw[df_rw['Year'] >= 2011].copy()
    
    district_data = df_filtered[df_filtered['District'] == request.district]
    if district_data.empty:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"District '{request.district}' not found in data"
        )
    
    if request.year:
        year_data = district_data[district_data['Year'] == request.year]
        if year_data.empty:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Year {request.year} not found for district {request.district}"
            )
        year_used = request.year
    else:
        year_data = district_data[district_data['Year'] <= 2024].sort_values('Year', ascending=False).head(1)
        year_used = int(year_data['Year'].values[0])
    
    row = year_data.iloc[0].copy()
    
    if 'Heat_Intensity_Mar' not in row or pd.isna(row.get('Heat_Intensity_Mar')):
        if 'Heat_Stress_Days_Mar' in row and 'Tmean_3' in row:
            row['Heat_Intensity_Mar'] = row['Heat_Stress_Days_Mar'] * row['Tmean_3']
        else:
            row['Heat_Intensity_Mar'] = 0
    
    if 'Late_Water' not in row or pd.isna(row.get('Late_Water')):
        if all(col in row for col in ['FEBRUARY RAINFALL (Millimeters)', 'MARCH RAINFALL (Millimeters)', 'TUBE WELLS AREA (1000 ha)']):
            row['Late_Water'] = row['FEBRUARY RAINFALL (Millimeters)'] + row['MARCH RAINFALL (Millimeters)'] + 0.1 * row['TUBE WELLS AREA (1000 ha)']
        else:
            row['Late_Water'] = 0
    
    if 'Fertilizer_Uptake' not in row or pd.isna(row.get('Fertilizer_Uptake')):
        if 'TOTAL RABI CONSUMPTION (tons)' in row:
            ndvi_mean = row.get('NDVI_mean', 1.0)
            if pd.isna(ndvi_mean):
                ndvi_mean = 1.0
            row['Fertilizer_Uptake'] = row['TOTAL RABI CONSUMPTION (tons)'] * ndvi_mean
        else:
            row['Fertilizer_Uptake'] = 0
    
    if 'NDVI_mean' not in row or pd.isna(row.get('NDVI_mean')):
        row['NDVI_mean'] = 1.0
    
    row['Year'] = str(int(row['Year']))
    
    if 'Is_Sandy_Soil' not in row or pd.isna(row.get('Is_Sandy_Soil')):
        row['Is_Sandy_Soil'] = "0"
    else:
        row['Is_Sandy_Soil'] = str(int(row['Is_Sandy_Soil']))
    
    numeric_features = wheat_metadata['features_numeric']
    categorical_features = wheat_metadata['features_categorical']
    all_features = numeric_features + categorical_features
    
    X_row = pd.DataFrame([row[all_features]])
    
    predicted_yield = float(wheat_model.predict(X_row)[0])
    
    total_production = predicted_yield * request.area
    
    return {
        "district": request.district,
        "year_used": year_used,
        "predicted_yield_kg_per_ha": round(predicted_yield, 2),
        "area_ha": request.area,
        "total_production_kg": round(total_production, 2)
    }

@app.post("/predict/maize")
def predict_maize(
    request: MaizePredictionRequest,
    current_user: User = Depends(get_current_user)
):
    X_row = pd.DataFrame([{
        'MAIZE AREA (1000 ha)': request.maize_area,
        'MAIZE HARVEST PRICE (Rs per Quintal)': request.maize_harvest_price,
        'Rain_x_Irrigation_Maize': request.rain_x_irrigation_maize,
        'SOIL_TYPE_PRIMARY': request.soil_type_primary,
        'Dist Name': request.dist_name,
        'Year': request.year
    }])
    
    predicted_yield = float(maize_model.predict(X_row)[0])
    
    total_production = predicted_yield * request.maize_area * 1000
    
    return {
        "predicted_yield_kg_per_ha": round(predicted_yield, 2),
        "area_1000_ha": request.maize_area,
        "total_production_kg": round(total_production, 2)
    }

@app.post("/predict/barley")
def predict_barley(
    request: BarleyPredictionRequest,
    current_user: User = Depends(get_current_user)
):
    X_row = pd.DataFrame([{
        'BARLEY AREA (1000 ha)': request.barley_area,
        'BARLEY HARVEST PRICE (Rs per Quintal)': request.barley_harvest_price,
        'Rain_x_Irrigation_Barley': request.rain_x_irrigation_barley,
        'SOIL_TYPE_PRIMARY': request.soil_type_primary,
        'Dist Name': request.dist_name,
        'Year': request.year
    }])
    
    predicted_yield = float(barley_model.predict(X_row)[0])
    
    total_production = predicted_yield * request.barley_area * 1000
    
    return {
        "predicted_yield_kg_per_ha": round(predicted_yield, 2),
        "area_1000_ha": request.barley_area,
        "total_production_kg": round(total_production, 2)
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=5000)
