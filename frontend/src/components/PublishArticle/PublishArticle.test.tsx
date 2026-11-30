import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import api from "../../utils/api";
import PublishArticle from "./index";

vi.mock("../../utils/api", () => ({
  default: { get: vi.fn(), post: vi.fn() },
}));

const ArticleDestination = () => {
  const { id } = useParams();
  return <p>Article page: {id}</p>;
};

const renderPublishArticle = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/publish"]}>
        <Routes>
          <Route path="/publish" element={<PublishArticle />} />
          <Route path="/articles/:id" element={<ArticleDestination />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

const submitArticle = async () => {
  fireEvent.change(screen.getByLabelText("Title"), {
    target: { value: "A title" },
  });
  fireEvent.change(screen.getByLabelText("Description"), {
    target: { value: "A description" },
  });
  fireEvent.change(screen.getByLabelText("Article text"), {
    target: { value: "Article text" },
  });
  fireEvent.click(await screen.findByLabelText("Fiction"));
  fireEvent.click(screen.getByRole("button", { name: "Publish article" }));
};

describe("PublishArticle", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(api.get).mockResolvedValue({
      data: [{ id: "genre-1", name: "Fiction" }],
    });
  });

  it("navigates to the newly created article after publishing", async () => {
    vi.mocked(api.post).mockResolvedValue({ data: { data: { id: "article-42" } } });
    renderPublishArticle();
    await submitArticle();

    expect(await screen.findByText("Article page: article-42")).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith("/articles", {
      title: "A title",
      description: "A description",
      text: "Article text",
      genres: ["Fiction"],
    });
  });

  it("keeps the form and shows an error when publishing fails", async () => {
    vi.mocked(api.post).mockRejectedValue(new Error("Publishing failed"));
    renderPublishArticle();
    await submitArticle();

    expect(await screen.findByRole("alert")).toHaveTextContent("Publishing failed");
    expect(screen.getByLabelText("Title")).toHaveValue("A title");
    expect(screen.queryByText(/Article page:/)).not.toBeInTheDocument();
  });

  it("does not navigate when the response has no article ID", async () => {
    vi.mocked(api.post).mockResolvedValue({ data: { data: {} } });
    renderPublishArticle();
    await submitArticle();

    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(screen.getByLabelText("Title")).toHaveValue("A title");
    expect(screen.queryByText(/Article page:/)).not.toBeInTheDocument();
  });
});
