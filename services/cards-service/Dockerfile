FROM python:3.12-slim


WORKDIR /app

COPY requirements.txt .
COPY app/ app/
COPY cards.db .
COPY Cards_img/ /Cards_img/

RUN pip install --no-cache-dir -r requirements.txt

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]