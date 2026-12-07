import api from "../api/client";

export async function startResearch(company) {
  const cleanCompany =
    typeof company === "string"
      ? company.trim()
      : String(company?.company || "").trim();

  const response = await api.post("/research", {
    company: cleanCompany,
  });

  return response.data.data;
}

export async function getResearchById(researchId, { signal } = {}) {
  const response = await api.get(
    `/research/${encodeURIComponent(researchId)}`,
    { signal }
  );

  return response.data.data;
}

export async function getResearchHistory({
  page = 1,
  limit = 10,
  signal,
} = {}) {
  const response = await api.get("/research", {
    params: {
      page,
      limit,
    },
    signal,
  });

  return response.data;
}

export async function deleteResearch(researchId) {
  const response = await api.delete(
    `/research/${encodeURIComponent(researchId)}`
  );

  return response.data;
}
