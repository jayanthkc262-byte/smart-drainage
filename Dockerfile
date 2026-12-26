FROM python:3.12-slim
WORKDIR /app
COPY requirements*.txt ./
RUN pip install --no-cache-dir -r requirements.txt -r requirements-push.txt && useradd --create-home app && mkdir /data && chown app /data
COPY api api
COPY migrations migrations
COPY ml/forest.json ml/forest.json
COPY manage.py .
ENV DW_HOME=/data PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
USER app
EXPOSE 8765
CMD ["python","-m","uvicorn","api.main:app","--host","0.0.0.0","--port","8765","--workers","1","--proxy-headers","--forwarded-allow-ips","172.29.17.2"]
