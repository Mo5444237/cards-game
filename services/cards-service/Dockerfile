FROM python:3.13-slim


WORKDIR /app

COPY requirements.txt .
COPY app/ app/
COPY cards.db .
COPY Cards_img/ /Cards_img/

RUN pip install --no-cache-dir -r requirements.txt

# Ensure openssl is available for cert generation in entrypoint
RUN apt-get update && apt-get install -y openssl curl && rm -rf /var/lib/apt/lists/*

COPY entrypoint.sh /entrypoint.sh
RUN sed -i 's/\r$//' /entrypoint.sh && chmod +x /entrypoint.sh

# Create a non-root system user/group for running the app
# Using uid/gid 1001 for the app user so it's consistent with the example
RUN addgroup --system --gid 1001 cards && \
	adduser --system --uid 1001 --ingroup cards cards && \
	# Ensure app files and entrypoint are owned by the app user
	chown -R cards:cards /app /entrypoint.sh /Cards_img || true

EXPOSE 8000

USER cards

ENTRYPOINT ["/entrypoint.sh"]