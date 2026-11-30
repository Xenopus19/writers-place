import { useQuery } from "@tanstack/react-query";
import { getLatestArticles } from "../services/articleService";

const useLatestArticles = (limit: number) =>
  useQuery({
    queryKey: ["articles", "latest", limit],
    queryFn: () => getLatestArticles(limit),
  });

export default useLatestArticles;
