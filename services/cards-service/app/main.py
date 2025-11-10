from fastapi import FastAPI, Query
from fastapi.responses import JSONResponse
import sqlite3

app = FastAPI(title="Elemental Duel - Cards Service")

DB_PATH = "cards.db"

def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

@app.get("/health")
def health():
    return {"status": "ok"}

@app.get("/ready")
def ready():
    try:
        conn = get_db_connection()
        conn.execute("SELECT 1")
        conn.close()
        return {"status": "ready"}
    except Exception as e:
        return {"status": "error", "details": str(e)}


@app.get("/cards")
def list_cards(
    element: str | None = Query(None, regex="^(FIRE|WATER|EARTH)$"),
    powerMin: int | None = Query(None, ge=1, le=10),
    powerMax: int | None = Query(None, ge=1, le=10),
    limit: int = Query(30, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    if powerMin and powerMax and powerMin > powerMax:
        return JSONResponse(
            status_code=422,
            content={
                "error": {
                    "code": "validation_error",
                    "message": "powerMin must be <= powerMax",
                }
            },
        )

    query = "SELECT * FROM cards WHERE 1=1"
    params = []

    if element:
        query += " AND element = ?"
        params.append(element)
    if powerMin:
        query += " AND power >= ?"
        params.append(powerMin)
    if powerMax:
        query += " AND power <= ?"
        params.append(powerMax)

 
    conn = get_db_connection()
    total = conn.execute(query, params).fetchall()
    total_count = len(total)



    rows = conn.execute(query, params).fetchall()
    conn.close()

    data = [
        {
            "id": row["id"],
            "name": row["name"],
            "element": row["element"],
            "power": row["power"],
            "imageUrl": row["image_url"],
            "description": row["description"],
        }
        for row in rows
    ]

    return {
        "data": data,
        "meta": {"total": total_count},
    }


@app.get("/cards/{card_id}")
def get_card(card_id: str):
    conn = get_db_connection()
    row = conn.execute("SELECT * FROM cards WHERE id = ?", (card_id,)).fetchone()
    conn.close()

    if row is None:
        return JSONResponse(
            status_code=404,
            content={
                "error": {
                    "code": "not_found",
                    "message": f"Card with id '{card_id}' not found",
                }
            },
        )

    return {
        "id": row["id"],
        "name": row["name"],
        "element": row["element"],
        "power": row["power"],
        "imageUrl": row["image_url"],
        "description": row["description"],
    }