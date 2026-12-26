from collections.abc import Callable

from src.agents.agents import (
    build_scraper_agent,
    build_search_agent,
    writer_chain,
    critic_chain,
)


def run_research_pipeline(
    topic: str,
    previous_context: str = "",
    progress_callback: Callable[[str, str], None] | None = None,
) -> dict[str, str]:
    state: dict[str, str] = {}

    def notify(stage: str, status: str) -> None:
        if progress_callback is not None:
            progress_callback(stage, status)

    print("\n"+"="*30)
    print("Step 1: Search Agent is working...")
    print("="*30)

    notify("search", "running")
    search_agent = build_search_agent()
    search_prompt = f"Search for information on {topic}."
    if previous_context:
        search_prompt += (
            "\n\nUse this context from the current conversation when helpful, "
            f"but prioritize current information:\n{previous_context}"
        )
    search_results = search_agent.invoke({
        "messages": [("user", search_prompt)]
        })

    state["search_results"] = search_results['messages'][-1].content
    print("\n Search Results: \n", state["search_results"])
    notify("search", "completed")


    print("\n"+"="*30)
    print("Step 2: Scraper Agent is working...")
    print("="*30)

    notify("scrape", "running")
    scraper_agent = build_scraper_agent()
    scraper_prompt = (
        f"Based on the search results for {topic}, select the most relevant URLs "
        "and scrape their pages. Summarize the useful information and keep the "
        f"source URLs.\n\nSearch results:\n{state['search_results']}"
    )
    scraper_results = scraper_agent.invoke({
        "messages": [("user", scraper_prompt)]
    })

    state["scraper_results"] = scraper_results['messages'][-1].content
    print("\n Scraper Results: \n", state["scraper_results"])
    notify("scrape", "completed")


    print("\n"+"="*30)
    print("Step 3: Writer Chain is working...")
    print("="*30)

    research_combined = (
        f"Search Results: \n {state['search_results']}\n\n"
        f"Scraper Results: \n {state['scraper_results']}"
    )
    if previous_context:
        research_combined = f"Previous conversation context:\n{previous_context}\n\n{research_combined}"

    notify("report", "running")
    state["report"] = writer_chain.invoke({
        "topic": topic,
        "research": research_combined,
    })
    print("\n Writer Chain Output: \n", state["report"])
    notify("report", "completed")


    # critic report
    print("\n"+"="*30)
    print("Step 4: Critic Chain is working...")
    print("="*30)

    notify("review", "running")
    state["critic_report"] = critic_chain.invoke({
        "report": state["report"],
    })
    print("\n Critic Chain Output: \n", state["critic_report"])
    notify("review", "completed")
    return state