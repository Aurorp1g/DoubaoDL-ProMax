import { NewVersionData } from "@/types";
import { useState } from "react";

export const useCheckVersion = () => {
  const [newVersion] = useState<NewVersionData>({
    body: "",
    isNew: false,
  });

  return { ...newVersion };
};