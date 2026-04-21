FROM node:22-bookworm

WORKDIR /app

COPY backend/requirements.txt ./requirements.txt
RUN curl -sS https://bootstrap.pypa.io/get-pip.py -o /tmp/get-pip.py \
    && python3 /tmp/get-pip.py --break-system-packages \
    && pip install --break-system-packages --no-cache-dir -r ./requirements.txt \
    && rm -f /tmp/get-pip.py

COPY backend/app ./app
COPY frontend/dist ./frontend/dist
COPY storage ./storage

EXPOSE 8000

CMD ["python3", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
