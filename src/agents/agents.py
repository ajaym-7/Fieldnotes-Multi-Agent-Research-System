import os

from langchain.agents import create_agent
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from dotenv import load_dotenv
from src.tools.tools import web_search, scrape_url

load_dotenv()

gemini_api_key = os.getenv("GEMINI_API_KEY")
if not gemini_api_key:
    raise RuntimeError("GEMINI_API_KEY is not set in the environment.")

llm = ChatGoogleGenerativeAI(
    model="gemini-3.5-flash-lite",
    api_key=gemini_api_key,
)

# Search Agent
def build_search_agent():
    return create_agent(
        model=llm,
        tools = [web_search, scrape_url],
    )

# Reader/ Scraper Agent
def build_scraper_agent():
    return create_agent(
        model=llm,
        tools = [scrape_url],
    )

# writer chain

writer_prompt = ChatPromptTemplate.from_messages([
    ("system", "You are an expert research writer. Write clear, concise, structured and insightful reports."),
    ("human", """Write a detailed research report on the topic below."

Topic: {topic}

Research Gathered: 
{research}

Structure the report as: 
- Introduction
- Key findings (minimum 3 well explained findings)
- Conclusion
- Sources and references (urls)

Be detailed, factual and professional."""),
])

writer_chain =  writer_prompt | llm | StrOutputParser()


# Critic chain

critic_prompt = ChatPromptTemplate.from_messages([
    ("system", "You are a sharp and constructive research critic. "
    "Critically analyze the research report and provide constructive feedback. "
    "Be honest and specific."),
    ("human", """Review the research report below and evaluate strictly.

Research Report:
{report}

Respond in this exact format:

Score: X/10

Strengths:
- ...
- ...

Weaknesses:
- ...

Area for Improvement:
- ...

One-line verdict:

Be detailed, factual and professional."""),
])

critic_chain = critic_prompt | llm | StrOutputParser()