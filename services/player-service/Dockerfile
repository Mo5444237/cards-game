# Use official Python image
FROM python:3.12-slim

RUN pip install --upgrade pip

# Set work directory
WORKDIR /app

# Install system dependencies for psycopg2 and openssl
RUN apt-get update && apt-get install -y gcc libpq-dev curl openssl && rm -rf /var/lib/apt/lists/*

# Copy requirements and install
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY app.py .
COPY data_validator.py .

# Copy and set entrypoint
COPY entrypoint.sh /entrypoint.sh
RUN sed -i 's/\r$//' /entrypoint.sh
RUN chmod +x /entrypoint.sh

# Expose port
EXPOSE 5000

# Run the app
ENTRYPOINT ["/entrypoint.sh"]