"use client";
import {
    SimilarProductsStructuredSchema,
    BrainstormingTechStructuredSchema,
    SummaryGenStructuredSchema,
    SuggestionStructuredSchema,
} from "@src/types/brainstorming";
import { Badge } from "@src/components/ui/badge";

function SafeLink({ url, children }: { url: string; children: React.ReactNode }) {
    let parsed: URL;
    try {
        parsed = new URL(url);
    } catch {
        return null;
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return (
        <a
            href={parsed.toString()}
            target="_blank"
            rel="noopener noreferrer"
            className="break-words text-primary underline underline-offset-2"
        >
            {children}
        </a>
    );
}
function Claim({
    text,
    urls,
    ids,
}: {
    text: string;
    urls: string[];
    ids: Map<string, number>;
}) {
    return (
        <span>
            {text}
            {urls.map((url) => (
                <span key={url} className="ml-1 align-super text-xs">
                    <SafeLink url={url}>[{ids.get(url) ?? "↗"}]</SafeLink>
                </span>
            ))}
        </span>
    );
}
function ResearchDetails({
    trace,
    sourceUrls = [],
}: {
    trace: {
        queries: Array<{ q: string; resultCount: number; ms: number }>;
        urlsExtracted: string[];
        urlsVerified: string[];
        droppedClaims: number;
    };
    sourceUrls?: string[];
}) {
    return (
        <details className="mt-5 rounded-lg border">
            <summary className="min-h-11 cursor-pointer px-4 py-3 text-sm font-medium">
                Research details
            </summary>
            <div className="space-y-3 border-t p-4 text-sm">
                <section>
                    <h4 className="font-semibold">Searches run</h4>
                    {trace.queries.length ? (
                        <ul className="mt-1 list-disc space-y-1 pl-5">
                            {trace.queries.map((query, index) => (
                                <li key={`${query.q}-${index}`}>
                                    {query.q}{" "}
                                    <span className="text-muted-foreground">
                                        ({query.resultCount} results ·{" "}
                                        {Math.round(query.ms)} ms)
                                    </span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-muted-foreground">No searches recorded.</p>
                    )}
                </section>
                <section>
                    <h4 className="font-semibold">Sources used</h4>
                    <div className="mt-1 flex flex-wrap gap-2">
                        {[...new Set([...trace.urlsVerified, ...sourceUrls])].map(
                            (url, index) => (
                                <span key={url} className="text-xs">
                                    <SafeLink url={url}>
                                        [{index + 1}] {new URL(url).hostname}
                                    </SafeLink>
                                </span>
                            ),
                        )}
                    </div>
                </section>
                <p className="text-xs text-muted-foreground">
                    {trace.droppedClaims} unsupported claim(s) omitted.
                </p>
            </div>
        </details>
    );
}

function SimilarProducts({ structured }: { structured: unknown }) {
    const parsed = SimilarProductsStructuredSchema.safeParse(structured);
    if (!parsed.success) return null;
    const data = parsed.data;
    const ids = new Map<string, number>();
    for (const product of data.products)
        for (const source of product.sources)
            if (!ids.has(source.url)) ids.set(source.url, ids.size + 1);
    const limited = data.flags.includes("limited_results");
    return (
        <div className="space-y-6">
            <section className="rounded-lg border bg-muted/30 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Idea profile
                </p>
                <h3 className="mt-1 text-lg font-semibold">
                    {data.ideaProfile.coreIdea}
                </h3>
                <p className="text-sm text-muted-foreground">
                    {data.ideaProfile.category} ·{" "}
                    {data.ideaProfile.targetUsers.join(", ")}
                </p>
            </section>
            {limited && (
                <p
                    role="status"
                    className="rounded-lg border border-amber-700/40 bg-amber-50 p-3 text-sm font-medium text-amber-950 dark:bg-amber-950 dark:text-amber-50"
                >
                    Limited results: fewer than three comparable products had enough
                    source material for a safe comparison.
                </p>
            )}
            {data.flags.includes("no_direct_competitors") && (
                <p role="status" className="rounded-lg border p-3 text-sm">
                    No direct competitors were found. These are the closest adjacent
                    products.
                </p>
            )}
            <div className="grid gap-4">
                {data.products.map((product) => (
                    <article key={product.url} className="rounded-xl border p-4 sm:p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <h3 className="text-lg font-semibold">
                                    <SafeLink url={product.url}>{product.name}</SafeLink>
                                </h3>
                                {product.relationship === "adjacent" && (
                                    <Badge variant="outline">
                                        Closest adjacent option
                                    </Badge>
                                )}
                                <p className="mt-1 text-sm">
                                    <Claim
                                        text={product.overview.text}
                                        urls={product.overview.sourceUrls}
                                        ids={ids}
                                    />
                                </p>
                            </div>
                            <Badge
                                variant={
                                    product.confidence === "high"
                                        ? "default"
                                        : "secondary"
                                }
                            >
                                {product.confidence} confidence
                            </Badge>
                        </div>
                        <div className="mt-4 grid gap-4 sm:grid-cols-2">
                            <section className="rounded-lg bg-emerald-50/70 p-3 dark:bg-emerald-950/30">
                                <h4 className="font-semibold">Pros</h4>
                                <ul className="mt-2 list-disc space-y-2 pl-5 text-sm">
                                    {product.pros.map((claim, index) => (
                                        <li key={`${claim.text}-${index}`}>
                                            <Claim
                                                text={claim.text}
                                                urls={claim.sourceUrls}
                                                ids={ids}
                                            />
                                            {claim.marketingOnly && (
                                                <Badge variant="outline" className="ml-2">
                                                    Vendor claim
                                                </Badge>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                                {!product.pros.length && (
                                    <p className="mt-1 text-sm text-muted-foreground">
                                        No supported pros found.
                                    </p>
                                )}
                            </section>
                            <section className="rounded-lg bg-rose-50/70 p-3 dark:bg-rose-950/30">
                                <h4 className="font-semibold">Cons and limitations</h4>
                                <ul className="mt-2 list-disc space-y-2 pl-5 text-sm">
                                    {product.cons.map((claim, index) => (
                                        <li key={`${claim.text}-${index}`}>
                                            <Claim
                                                text={claim.text}
                                                urls={claim.sourceUrls}
                                                ids={ids}
                                            />
                                        </li>
                                    ))}
                                </ul>
                                {!product.cons.length && (
                                    <p className="mt-1 text-sm text-muted-foreground">
                                        No supported limitations found.
                                    </p>
                                )}
                            </section>
                        </div>
                        <section className="mt-4 rounded-lg border p-3">
                            <h4 className="font-semibold">Pricing</h4>
                            <p className="mt-1 text-sm">
                                {product.pricing.text ? (
                                    <Claim
                                        text={product.pricing.text}
                                        urls={product.pricing.sourceUrls}
                                        ids={ids}
                                    />
                                ) : (
                                    "Not stated in retrieved sources."
                                )}
                                {product.pricing.asOf ? (
                                    <span className="text-muted-foreground">
                                        {" "}
                                        · {product.pricing.asOf}
                                    </span>
                                ) : null}
                            </p>
                        </section>
                        <details className="mt-3">
                            <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">
                                {product.sources.length} sources
                            </summary>
                            <ul className="space-y-2 border-t pt-3 text-sm">
                                {product.sources.map((source) => (
                                    <li key={source.url}>
                                        [{ids.get(source.url)}]{" "}
                                        <SafeLink url={source.url}>
                                            {source.title}
                                        </SafeLink>
                                        {source.publishedDate ? (
                                            <span className="text-muted-foreground">
                                                {" "}
                                                · {source.publishedDate}
                                            </span>
                                        ) : null}
                                    </li>
                                ))}
                            </ul>
                        </details>
                    </article>
                ))}
            </div>
            <section className="rounded-xl border p-4 sm:p-5">
                <h3 className="text-lg font-semibold">Comparison</h3>
                <div className="mt-3 overflow-x-auto">
                    <table className="min-w-[640px] border-collapse text-left text-sm">
                        <thead>
                            <tr>
                                <th className="border-b p-2">Feature</th>
                                {data.products.map((product) => (
                                    <th className="border-b p-2" key={product.name}>
                                        {product.name}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {data.comparison.features.map((feature) => (
                                <tr key={feature}>
                                    <th className="border-b p-2 font-medium">
                                        {feature}
                                    </th>
                                    {data.products.map((product) => {
                                        const row = data.comparison.products.find(
                                            (item) => item.name === product.name,
                                        );
                                        return (
                                            <td
                                                className="border-b p-2 align-top"
                                                key={product.name}
                                            >
                                                <Claim
                                                    text={
                                                        row?.values[feature] ??
                                                        "Not found"
                                                    }
                                                    urls={row?.sourceUrls ?? []}
                                                    ids={ids}
                                                />
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
            <section className="rounded-xl border-l-4 border-primary bg-primary/5 p-4 sm:p-5">
                <h3 className="text-lg font-semibold">Market gaps</h3>
                <ul className="mt-2 list-disc space-y-2 pl-5 text-sm">
                    {data.marketGaps.map((gap, index) => (
                        <li key={`${gap.text}-${index}`}>
                            <Claim text={gap.text} urls={gap.sourceUrls} ids={ids} />
                        </li>
                    ))}
                </ul>
                {!data.marketGaps.length && (
                    <p className="text-sm text-muted-foreground">
                        No supported market gaps identified.
                    </p>
                )}
            </section>
            <ResearchDetails trace={data.researchTrace} sourceUrls={[...ids.keys()]} />
        </div>
    );
}

function TechnologyResearch({ structured }: { structured: unknown }) {
    const parsed = BrainstormingTechStructuredSchema.safeParse(structured);
    if (!parsed.success) return null;
    const data = parsed.data;
    const ids = new Map<string, number>();
    for (const area of data.areas)
        for (const option of area.options)
            for (const url of [
                option.documentationUrl,
                ...option.whatItDoes.sourceUrls,
                ...option.whyItFits.sourceUrls,
                ...option.pros.flatMap((claim) => claim.sourceUrls),
                ...option.cons.flatMap((claim) => claim.sourceUrls),
            ])
                if (!ids.has(url)) ids.set(url, ids.size + 1);
    for (const item of data.mentionedAssessment)
        for (const url of item.assessment.sourceUrls)
            if (!ids.has(url)) ids.set(url, ids.size + 1);
    for (const item of data.starterStack)
        for (const url of item.reason.sourceUrls)
            if (!ids.has(url)) ids.set(url, ids.size + 1);
    const optionCard = (option: (typeof data.areas)[number]["options"][number]) => (
        <article
            key={`${option.name}-${option.documentationUrl}`}
            className="rounded-lg border p-3"
        >
            <div className="flex flex-wrap items-start justify-between gap-2">
                <h4 className="font-semibold">{option.name}</h4>
                <Badge variant={option.mentionedInConversation ? "secondary" : "outline"}>
                    {option.mentionedInConversation
                        ? "Mentioned in conversation"
                        : "New suggestion"}
                </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
                {option.type}
                {option.deprecated ? " · Deprecated or end of life" : ""}
            </p>
            <p className="mt-2 text-sm">
                <strong>Why it fits:</strong>{" "}
                <Claim
                    text={option.whyItFits.text}
                    urls={option.whyItFits.sourceUrls}
                    ids={ids}
                />
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                    <h5 className="text-sm font-semibold">Pros</h5>
                    <ul className="list-disc pl-5 text-sm">
                        {option.pros.map((claim, index) => (
                            <li key={index}>
                                <Claim
                                    text={claim.text}
                                    urls={claim.sourceUrls}
                                    ids={ids}
                                />
                            </li>
                        ))}
                    </ul>
                </div>
                <div>
                    <h5 className="text-sm font-semibold">Cons</h5>
                    <ul className="list-disc pl-5 text-sm">
                        {option.cons.map((claim, index) => (
                            <li key={index}>
                                <Claim
                                    text={claim.text}
                                    urls={claim.sourceUrls}
                                    ids={ids}
                                />
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
            {option.maturity && (
                <p className="mt-2 text-sm">
                    <strong>Maturity:</strong>{" "}
                    <Claim
                        text={option.maturity.text}
                        urls={option.maturity.sourceUrls}
                        ids={ids}
                    />
                </p>
            )}
            {option.licenseOrPricing && (
                <p className="mt-2 text-sm">
                    <strong>License or pricing:</strong>{" "}
                    <Claim
                        text={option.licenseOrPricing.text}
                        urls={option.licenseOrPricing.sourceUrls}
                        ids={ids}
                    />
                </p>
            )}
            <p className="mt-3 text-sm">
                <SafeLink url={option.documentationUrl}>
                    Documentation: {option.documentationTitle}
                </SafeLink>{" "}
                [{ids.get(option.documentationUrl)}]
            </p>
        </article>
    );
    return (
        <div className="space-y-5">
            {data.flags.includes("limited_results") && (
                <p
                    role="status"
                    className="rounded-lg border border-amber-700/40 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-50"
                >
                    Some capability areas have fewer than three verified options.
                </p>
            )}
            {data.areas.map((area) => (
                <details key={area.name} className="rounded-xl border" open>
                    <summary className="min-h-12 cursor-pointer px-4 py-3 font-semibold">
                        {area.name}{" "}
                        <span className="text-sm font-normal text-muted-foreground">
                            ({area.options.length} options)
                        </span>
                    </summary>
                    <div className="space-y-3 border-t p-3">
                        <div className="hidden overflow-x-auto md:block">
                            <table className="min-w-[760px] border-collapse text-left text-sm">
                                <thead>
                                    <tr>
                                        {[
                                            "Option",
                                            "Type",
                                            "Why it fits",
                                            "Pros",
                                            "Cons",
                                            "Docs",
                                        ].map((heading) => (
                                            <th className="border-b p-2" key={heading}>
                                                {heading}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {area.options.map((option) => (
                                        <tr key={option.name}>
                                            <td className="border-b p-2">
                                                <div className="font-semibold">
                                                    {option.name}
                                                </div>
                                                <Badge
                                                    variant={
                                                        option.mentionedInConversation
                                                            ? "secondary"
                                                            : "outline"
                                                    }
                                                >
                                                    {option.mentionedInConversation
                                                        ? "Mentioned"
                                                        : "New suggestion"}
                                                </Badge>
                                            </td>
                                            <td className="border-b p-2">
                                                {option.type}
                                            </td>
                                            <td className="border-b p-2">
                                                <Claim
                                                    text={option.whyItFits.text}
                                                    urls={option.whyItFits.sourceUrls}
                                                    ids={ids}
                                                />
                                            </td>
                                            <td className="border-b p-2">
                                                {option.pros.map((claim) => (
                                                    <p key={claim.text}>
                                                        <Claim
                                                            text={claim.text}
                                                            urls={claim.sourceUrls}
                                                            ids={ids}
                                                        />
                                                    </p>
                                                ))}
                                            </td>
                                            <td className="border-b p-2">
                                                {option.cons.map((claim) => (
                                                    <p key={claim.text}>
                                                        <Claim
                                                            text={claim.text}
                                                            urls={claim.sourceUrls}
                                                            ids={ids}
                                                        />
                                                    </p>
                                                ))}
                                            </td>
                                            <td className="border-b p-2">
                                                <SafeLink url={option.documentationUrl}>
                                                    {option.documentationTitle}
                                                </SafeLink>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <div className="grid gap-3 md:hidden">
                            {area.options.map(optionCard)}
                        </div>
                    </div>
                </details>
            ))}
            <section className="rounded-xl border bg-muted/30 p-4">
                <h3 className="text-lg font-semibold">
                    Technologies mentioned in the conversation: assessment
                </h3>
                <ul className="mt-2 list-disc space-y-2 pl-5 text-sm">
                    {data.mentionedAssessment.map((item) => (
                        <li key={item.name}>
                            <strong>
                                {item.name} · {item.status}:
                            </strong>{" "}
                            <Claim
                                text={item.assessment.text}
                                urls={item.assessment.sourceUrls}
                                ids={ids}
                            />
                        </li>
                    ))}
                </ul>
            </section>
            <section className="rounded-xl border border-primary/40 bg-primary/5 p-4">
                <h3 className="text-lg font-semibold">Suggested starter stack</h3>
                <ul className="mt-2 list-disc space-y-2 pl-5 text-sm">
                    {data.starterStack.map((item, index) => (
                        <li key={`${item.area}-${index}`}>
                            <strong>
                                {item.area}: {item.option}
                            </strong>{" "}
                            —{" "}
                            <Claim
                                text={item.reason.text}
                                urls={item.reason.sourceUrls}
                                ids={ids}
                            />
                        </li>
                    ))}
                </ul>
            </section>
            <ResearchDetails trace={data.researchTrace} sourceUrls={[...ids.keys()]} />
        </div>
    );
}

function SummaryResearch({ structured }: { structured: unknown }) {
    const parsed = SummaryGenStructuredSchema.safeParse(structured);
    if (!parsed.success) return null;
    const data = parsed.data;
    return (
        <div className="space-y-6">
            {[
                ["Core idea and overview", data.coreIdea.text],
                [
                    "Ideas discussed",
                    data.ideasDiscussed.map((item) => item.text).join("\n"),
                ],
                [
                    "Decisions made",
                    data.decisionsMade.map((item) => item.text).join("\n"),
                ],
                [
                    "Problems and challenges identified",
                    data.problemsAndChallenges.map((item) => item.text).join("\n"),
                ],
                [
                    "Technologies",
                    data.technologiesMentioned.map((item) => item.text).join("\n"),
                ],
                [
                    "Questions and unresolved thoughts",
                    data.questionsAndUnresolvedThoughts
                        .map((item) => item.text)
                        .join("\n"),
                ],
                ["Personalised summary", data.personalisedSummary.text],
                [
                    "Alternate approaches discussed",
                    data.alternateApproachesDiscussed.map((item) => item.text).join("\n"),
                ],
            ].map(([heading, text]) => (
                <section key={heading} className="rounded-lg border p-4">
                    <h3 className="font-semibold">{heading}</h3>
                    <p className="mt-2 whitespace-pre-line text-sm leading-6">
                        {text || "Not mentioned"}
                    </p>
                </section>
            ))}
            <section className="rounded-xl border-l-4 border-primary p-4">
                <h3 className="text-lg font-semibold">
                    Alternate approaches you could explore
                </h3>
                <div className="mt-3 grid gap-3">
                    {data.alternateApproachesSuggested.map((item, index) => (
                        <article
                            key={`${item.idea}-${index}`}
                            className="rounded-lg border p-3"
                        >
                            <div className="flex flex-wrap gap-2">
                                <h4 className="font-semibold">{item.idea}</h4>
                                <Badge>AI-suggested</Badge>
                                {item.ungrounded && <Badge variant="outline">Idea</Badge>}
                            </div>
                            <dl className="mt-2 space-y-1 text-sm">
                                <div>
                                    <dt className="inline font-medium">
                                        How it differs:{" "}
                                    </dt>
                                    <dd className="inline">{item.difference}</dd>
                                </div>
                                <div>
                                    <dt className="inline font-medium">Trade-offs: </dt>
                                    <dd className="inline">{item.tradeoffs}</dd>
                                </div>
                                <div>
                                    <dt className="inline font-medium">When better: </dt>
                                    <dd className="inline">{item.whenBetter}</dd>
                                </div>
                                <div>
                                    <dt className="inline font-medium">First step: </dt>
                                    <dd className="inline">{item.firstStep}</dd>
                                </div>
                            </dl>
                            {item.sourceUrls.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-3">
                                    {item.sourceUrls.map((url, sourceIndex) => (
                                        <SafeLink key={url} url={url}>
                                            Source {sourceIndex + 1}
                                        </SafeLink>
                                    ))}
                                </div>
                            )}
                        </article>
                    ))}
                </div>
            </section>
            <ResearchDetails trace={data.researchTrace} />
        </div>
    );
}

function PositioningSuggestions({ structured }: { structured: unknown }) {
    const parsed = SuggestionStructuredSchema.safeParse(structured);
    if (!parsed.success) return null;
    return (
        <div className="space-y-3">
            {parsed.data.suggestions.map((item, index) => (
                <article key={`${item.idea}-${index}`} className="rounded-lg border p-4">
                    <h3 className="text-lg font-semibold">{item.idea}</h3>
                    <p className="mt-2 text-sm">{item.differentiator}</p>
                    <p className="mt-2 text-sm">
                        <strong>First step:</strong> {item.firstStep}
                    </p>
                    <ul className="mt-2 list-disc pl-5 text-sm">
                        {item.productGaps.map((gap, gapIndex) => (
                            <li key={`${gap.productName}-${gapIndex}`}>
                                <strong>{gap.productName}:</strong> {gap.gap}{" "}
                                {gap.sourceUrls.map((url) => (
                                    <span className="ml-1" key={url}>
                                        <SafeLink url={url}>Source</SafeLink>
                                    </span>
                                ))}
                            </li>
                        ))}
                    </ul>
                </article>
            ))}
            <ResearchDetails trace={parsed.data.researchTrace} />
        </div>
    );
}

export function BrainstormingResearchRenderer({
    nodeId,
    structured,
}: {
    nodeId: string;
    structured: unknown;
}) {
    if (nodeId === "similarProductsResearcherAgent")
        return <SimilarProducts structured={structured} />;
    if (nodeId === "brainstormingTechResearcherAgent")
        return <TechnologyResearch structured={structured} />;
    if (nodeId === "summaryGenAgent") return <SummaryResearch structured={structured} />;
    if (nodeId === "suggestionAgent")
        return <PositioningSuggestions structured={structured} />;
    return null;
}
