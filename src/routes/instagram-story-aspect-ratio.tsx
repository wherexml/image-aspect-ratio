import { createFileRoute } from "@tanstack/react-router";
import {
  getSocialPageByPath,
  SocialPlatformRelatedNav,
  SocialPlatformStudioV2,
} from "@/components/v2/SocialRatioV2";
import { SocialPlatformReference } from "@/components/v3/SocialReference";
import { V3PageShell } from "@/components/v3/V3PageShell";
import { VerticalCrossPlatformComparison } from "@/components/v3/VideoComparisonDiagram";
import { SOCIAL_UPDATED } from "@/content/social-ratios";
import { previewSeoMeta, seoLinks, seoScripts } from "@/lib/seo";

const page = getSocialPageByPath("/instagram-story-aspect-ratio");

export const Route = createFileRoute("/instagram-story-aspect-ratio")({
  head: () => ({
    meta: previewSeoMeta(page.title, page.description, page.path),
    links: seoLinks(page.path),
    scripts: seoScripts(page.title, page.description, page.path, true, SOCIAL_UPDATED, page.questions),
  }),
  component: InstagramStoryPage,
});

function InstagramStoryPage() {
  return (
    <V3PageShell
      title={`${page.name} Aspect Ratio`}
      hero={{
        title: (
          <>
            {page.name} <span className="text-primary">Aspect Ratio</span>
          </>
        ),
        description: page.answer,
      }}
    >
      <SocialPlatformStudioV2
        path="/instagram-story-aspect-ratio"
        reference={<SocialPlatformReference path="/instagram-story-aspect-ratio" />}
      />
      <VerticalCrossPlatformComparison currentPath="/instagram-story-aspect-ratio" />
      <SocialPlatformRelatedNav currentPath="/instagram-story-aspect-ratio" rootLinks />
    </V3PageShell>
  );
}
