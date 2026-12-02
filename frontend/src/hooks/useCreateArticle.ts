import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createArticle } from "../services/articleService";
import { articleQueryKeys } from "../utils/articleQueryKeys";

const useCreateArticle = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createArticle,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: articleQueryKeys.all }),
  });
};

export default useCreateArticle;
