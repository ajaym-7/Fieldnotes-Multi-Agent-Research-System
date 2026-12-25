# create a virtual environment and activate it

python -m venv venv
.\venv\Scripts\Activate.ps1

pip install -r requirements.txt

Set `GEMINI_API_KEY` and `TAVILY_API_KEY` in your local `.env` file, then run:

```powershell
python main.py
```

