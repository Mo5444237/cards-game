FROM python:3.12-slim


WORKDIR /app

COPY requirements.txt .
COPY app/ app/
COPY cards.db .
COPY Cards_img/ /Cards_img/

RUN pip install --no-cache-dir -r requirements.txt

# Ensure openssl is available for cert generation in entrypoint
RUN apt-get update && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

COPY entrypoint.sh /entrypoint.sh
RUN sed -i 's/\r$//' /entrypoint.sh && chmod +x /entrypoint.sh

EXPOSE 8000

ENTRYPOINT ["/entrypoint.sh"]