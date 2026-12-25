from src.tools.tools import scrape_url, web_search

if __name__ == "__main__":
    output = web_search.invoke("Latest stocks news", max_results=5)
    #print(output)

    doc = scrape_url.invoke("http://economictimes.indiatimes.com/markets/stocks/news")
    print(doc.page_content)