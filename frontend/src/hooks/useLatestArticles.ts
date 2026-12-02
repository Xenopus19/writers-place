import { useQuery } from "@tanstack/react-query";
import { getLatestArticles } from "../services/articleService";
import { articleQueryKeys } from "../utils/articleQueryKeys";

const useLatestArticles = (limit: number) =>
  useQuery({
    queryKey: articleQueryKeys.list("latest", limit),
    queryFn: () => getLatestArticles(limit),
  });

export default useLatestArticles;
