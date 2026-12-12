const README_ONLY_SECTIONS = new Set(["Table of contents", "Documentation"]);

export const isDocumentationSiteSection = (title: string) =>
  !README_ONLY_SECTIONS.has(title);
