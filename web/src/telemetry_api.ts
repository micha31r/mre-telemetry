import { apiRequest } from "@mre/auth-web";


export type Project = {
  id: string;
  name: string;
  encryption: boolean;
};

export type ServiceKey = {
  id: string;
  project_id: string;
  name: string;
  can_delete: boolean;
};

export type GeneratedServiceKey = ServiceKey & {
  service_key: string;
};

export type TagValue = string | number;

export type Tags = Record<string, TagValue>;

export type Item = {
  name: string;
  timestamp: string;
  tags: Tags;
  details: string | null;
  lifespan: number | null;
};

export type NewItem = {
  name: string;
  tags?: Tags;
  details?: string;
  lifespan?: number;
};

/**
 * Filters for finding or deleting items. Dates are ISO date-times with a time
 * zone, and each tag is written as key:value.
 */
export type ItemFilters = {
  name: string | null;
  tags: string[];
  since: string | null;
  until: string | null;
};

export type FoundItems = {
  items: Item[];
  total: number;
};

export type ViewingMode = "views" | "visitors";

export type Counts = {
  count: number;
  visitors: number;
  sum: number;
};

export type Period = Counts & {
  start: string;
};

export type Group = Counts & {
  // Null for the items without the tag.
  value: string | null;
};

export type Summary = {
  visitors: number;
  days: Period[];
  months: Period[];
  groups: Group[];
  tags: {
    name: string;
    has_numbers: boolean;
  }[];
};

type ProjectList = {
  projects: Project[];
};

type ServiceKeyList = {
  keys: ServiceKey[];
};

type StoredItems = {
  stored: number;
};

type DeletedItems = {
  deleted: number;
};

export async function listProjects(): Promise<Project[]> {
  const projectList = await apiRequest<ProjectList>("GET", "/v1/projects");
  return projectList.projects;
}

export async function createProject(name: string, encryption: boolean): Promise<Project> {
  return apiRequest<Project>("POST", "/v1/projects", { name, encryption });
}

export async function deleteProject(projectId: string): Promise<void> {
  await apiRequest("DELETE", `/v1/projects/${projectId}`);
}

export async function listServiceKeys(projectId: string): Promise<ServiceKey[]> {
  const serviceKeyList = await apiRequest<ServiceKeyList>("GET", "/v1/keys");
  const projectKeys = serviceKeyList.keys.filter((key) => key.project_id === projectId);
  return projectKeys;
}

export async function generateServiceKey(
  projectId: string,
  name: string,
  canDelete: boolean,
): Promise<GeneratedServiceKey> {
  return apiRequest<GeneratedServiceKey>("POST", "/v1/keys/generate", {
    project_id: projectId,
    name,
    can_delete: canDelete,
  });
}

export async function deleteServiceKey(keyId: string): Promise<void> {
  await apiRequest("DELETE", `/v1/keys/${keyId}`);
}

export function hasAnyFilter(filters: ItemFilters): boolean {
  const hasName = filters.name !== null;
  const hasTags = filters.tags.length > 0;
  const hasDates = filters.since !== null || filters.until !== null;
  return hasName || hasTags || hasDates;
}

function buildFilterParameters(filters: ItemFilters): URLSearchParams {
  const parameters = new URLSearchParams();

  if (filters.name !== null) {
    parameters.append("name", filters.name);
  }

  for (const tag of filters.tags) {
    parameters.append("tag", tag);
  }

  if (filters.since !== null) {
    parameters.append("since", filters.since);
  }

  if (filters.until !== null) {
    parameters.append("until", filters.until);
  }

  return parameters;
}

export async function findItems(
  projectId: string,
  filters: ItemFilters,
  page: number,
  limit: number,
): Promise<FoundItems> {
  const parameters = buildFilterParameters(filters);
  parameters.append("page", String(page));
  parameters.append("limit", String(limit));

  const path = `/v1/projects/${projectId}/items?${parameters}`;
  return apiRequest<FoundItems>("GET", path);
}

/**
 * Counts the matching items and their visitors, and adds up the numbers of sumTag.
 * Groups are the values of the groupBy tag, or the item names without one. Days are in
 * the browser's time zone.
 */
export async function summariseItems(
  projectId: string,
  filters: ItemFilters,
  groupBy: string | null,
  sumTag: string | null,
  viewingMode: ViewingMode,
): Promise<Summary> {
  const parameters = buildFilterParameters(filters);
  parameters.append("time_zone", Intl.DateTimeFormat().resolvedOptions().timeZone);

  if (groupBy !== null) {
    parameters.append("group_by", groupBy);
  }

  if (viewingMode === "visitors") {
    parameters.append("order_by", "visitors");
  } else if (sumTag !== null) {
    parameters.append("sum", sumTag);
    parameters.append("order_by", "sum");
  }

  return apiRequest<Summary>("GET", `/v1/projects/${projectId}/summary?${parameters}`);
}

export async function addItem(projectId: string, item: NewItem): Promise<void> {
  const body = {
    items: [item],
  };

  await apiRequest<StoredItems>("POST", `/v1/projects/${projectId}/items`, body);
}

/**
 * Deletes every item of the project that matches the filters and returns how
 * many were deleted. The backend refuses a request with no filters.
 */
export async function deleteItems(projectId: string, filters: ItemFilters): Promise<number> {
  const parameters = buildFilterParameters(filters);
  const path = `/v1/projects/${projectId}/items?${parameters}`;
  const deletedItems = await apiRequest<DeletedItems>("DELETE", path);
  return deletedItems.deleted;
}
