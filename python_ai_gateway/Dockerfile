FROM python:3.11-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV PIP_NO_CACHE_DIR=1

RUN apt-get update \
  && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 \
  && rm -rf /var/lib/apt/lists/*

COPY python_ai_gateway/requirements.txt /tmp/requirements.txt
RUN pip install --upgrade pip \
  && pip install -r /tmp/requirements.txt

COPY python_ai_gateway ./python_ai_gateway
COPY OdontoX/shared ./OdontoX/shared

RUN mkdir -p /app/chroma /app/models /app/doctor_agent_state

EXPOSE 8001

CMD ["uvicorn", "python_ai_gateway.app:app", "--host", "0.0.0.0", "--port", "8001"]
