from src.pipelines.pipeline import run_research_pipeline

if __name__ == "__main__":
    topic = input("Enter the research topic: ")
    results = run_research_pipeline(topic)
    print("\nFinal Results: \n", results)