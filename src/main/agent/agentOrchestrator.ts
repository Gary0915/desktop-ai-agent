import type { LLMProvider } from "../ai/openRouterProvider";
import type { KnowledgeSearchResult } from "../knowledge/knowledgeIndex";
import type { SearchProvider } from "../search/searchProvider";

export interface AgentSource {
  title: string;
  url: string;
  type: "document" | "web" | "screen";
}

export interface AgentContextItem {
  id: string;
  title: string;
  type: "document" | "web" | "screen";
  content: string;
  source?: string;
}

export interface AgentAnswerRequest {
  question: string;
  useWebSearch?: boolean;
  screenText?: string;
}

export interface AgentAnswer {
  content: string;
  sources: AgentSource[];
  contextItems?: AgentContextItem[];
  contextText?: string;
  conversationId?: string;
}

interface AgentOrchestratorOptions {
  llm: LLMProvider;
  search?: SearchProvider;
  defaultModel: string;
  retrieveKnowledge: (question: string) => Promise<KnowledgeSearchResult[]>;
}

export class AgentOrchestrator {
  private readonly llm: LLMProvider;
  private readonly search?: SearchProvider;
  private readonly defaultModel: string;
  private readonly retrieveKnowledge: (question: string) => Promise<KnowledgeSearchResult[]>;

  constructor(options: AgentOrchestratorOptions) {
    this.llm = options.llm;
    this.search = options.search;
    this.defaultModel = options.defaultModel;
    this.retrieveKnowledge = options.retrieveKnowledge;
  }

  async answer(request: AgentAnswerRequest): Promise<AgentAnswer> {
    const knowledge = await this.retrieveKnowledge(request.question);
    const webResults = request.useWebSearch && this.search ? await this.search.search(request.question) : undefined;
    const contextItems = buildContextItems(knowledge, webResults?.results ?? [], request.screenText);
    const contextText = formatContextItems(contextItems);
    const sources = buildSources(knowledge, webResults?.results ?? [], request.screenText);

    const response = await this.llm.chat({
      model: this.defaultModel,
      messages: [
        {
          role: "system",
          content:
            "You are a read-only Windows desktop AI assistant. Answer in Traditional Chinese when the user writes Chinese. Use only the provided local, screen, and web context. Cite uncertainty clearly and do not claim to operate the computer."
        },
        {
          role: "user",
          content: [
            `User question:\n${request.question}`,
            "",
            "Available context:",
            contextText || "No retrieved context was available."
          ].join("\n")
        }
      ]
    });

    return {
      content: response.content,
      sources,
      contextItems,
      contextText
    };
  }
}

function buildContextItems(
  knowledge: KnowledgeSearchResult[],
  webResults: Array<{ title: string; url: string; content: string }>,
  screenText?: string
): AgentContextItem[] {
  const documentItems = knowledge.map((result, index) => ({
    id: `D${index + 1}`,
    title: result.title,
    type: "document" as const,
    content: result.text,
    source: result.sourcePath
  }));
  const webItems = webResults.map((result, index) => ({
    id: `W${index + 1}`,
    title: result.title,
    type: "web" as const,
    content: `${result.url}\n${result.content}`,
    source: result.url
  }));
  const screenItems = screenText?.trim()
    ? [
        {
          id: "S1",
          title: "Current screen",
          type: "screen" as const,
          content: screenText,
          source: "screen://latest"
        }
      ]
    : [];

  return [...documentItems, ...webItems, ...screenItems];
}

function formatContextItems(items: AgentContextItem[]): string {
  return items.map((item) => `[${item.id}] ${item.title}\n${item.content}`).join("\n\n");
}

function buildSources(
  knowledge: KnowledgeSearchResult[],
  webResults: Array<{ title: string; url: string }>,
  screenText?: string
): AgentSource[] {
  const documentSources = uniqueByUrl(
    knowledge.map((result) => ({
      title: result.title,
      url: result.sourcePath,
      type: "document" as const
    }))
  );
  const webSources = webResults.map((result) => ({
    title: result.title,
    url: result.url,
    type: "web" as const
  }));
  const screenSources = screenText
    ? [
        {
          title: "Current screen capture",
          url: "screen://latest",
          type: "screen" as const
        }
      ]
    : [];

  return [...documentSources, ...webSources, ...screenSources];
}

function uniqueByUrl(sources: AgentSource[]): AgentSource[] {
  const seen = new Set<string>();
  return sources.filter((source) => {
    if (seen.has(source.url)) {
      return false;
    }
    seen.add(source.url);
    return true;
  });
}
