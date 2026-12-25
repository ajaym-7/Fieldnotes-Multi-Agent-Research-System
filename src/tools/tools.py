from dotenv import load_dotenv
import os
import re
import requests
from tavily import TavilyClient
from tavily.errors import InvalidAPIKeyError
from bs4 import BeautifulSoup
from readability import Document as ReadabilityDocument
from langchain_core.documents import Document as LangChainDocument
from langchain_core.tools import tool
import trafilatura

load_dotenv()

tavily_api_key = os.getenv("TAVILY_API_KEY")
if not tavily_api_key:
    raise RuntimeError("TAVILY_API_KEY is not set in the environment.")

tavily = TavilyClient(api_key=tavily_api_key)

@tool
def web_search(query: str, max_results: int = 5) -> str:
    """
    Perform a web search using the Tavily API.

    Args:
        query (str): The search query.
        max_results (int): The maximum number of results to return.

    Returns:
        str: A string containing the search results.
    """
    try:
        response = tavily.search(query=query, max_results=max_results)
    except InvalidAPIKeyError as exc:
        raise RuntimeError(
            "Tavily rejected TAVILY_API_KEY. Verify that the key is valid."
        ) from exc

    out = []
    for result in response["results"]:
        out.append(f"Title: {result['title']}\nURL: {result['url']}\nSnippet: {result['content'][:300]}\n")
    return "\n----\n".join(out) or "No search results found."

@tool
def scrape_url(url: str) -> LangChainDocument:
    """Fetch a URL and return its cleaned main content as a LangChain Document."""
    try:
        response = requests.get(url, timeout=15)
        response.raise_for_status()
    except requests.RequestException as exc:
        raise RuntimeError(f"Failed to fetch {url}: {exc}") from exc

    html = response.text
    readability_document = ReadabilityDocument(html, url=url)
    title = readability_document.title()

    content = trafilatura.extract(
        html,
        url=url,
        include_comments=False,
        include_tables=False,
    )
    if not content:
        content = BeautifulSoup(
            readability_document.summary(), "html.parser"
        ).get_text(separator="\n", strip=True)

    content = re.sub(r"[ \t]+", " ", content)
    content = re.sub(r"\n\s*\n+", "\n\n", content).strip()
    if not content:
        raise ValueError(f"No readable content found at {url}")

    return LangChainDocument(
        page_content=content,
        metadata={"source": url, "title": title},
    )