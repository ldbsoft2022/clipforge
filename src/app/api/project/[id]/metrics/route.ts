import { NextRequest, NextResponse } from "next/server";
import { eq, desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { publishMetrics, projects, scripts as scriptsTable } from "@/lib/db/schema";
import { apiError } from "@/lib/api-error";
import { parsePublishMetricsInput } from "@/lib/publish-metrics-validation";

const SAFE_ID = /^[a-zA-Z0-9\-]+$/;

/** GET /api/project/[id]/metrics —— list the publish metrics recorded for this project (newest → oldest) */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!id || !SAFE_ID.test(id)) return apiError(req, "无效的项目ID", "Invalid project ID");
  const db = getDb();
  const rows = await db
    .select()
    .from(publishMetrics)
    .where(eq(publishMetrics.projectId, id))
    .orderBy(desc(publishMetrics.createdAt));
  return NextResponse.json({ metrics: rows });
}

/**
 * POST /api/project/[id]/metrics —— record one post-publish metrics entry.
 * style/category are frozen here (prefer the passed-in values; fall back to the project's latest script style / product category),
 * so future style-based aggregation is not contaminated by later edits.
 * body: { style?, category?, platform?, views?, likes?, comments?, shares?, orders?, clicks?, refunds?, grossRevenue?, refundAmount?, commissionAmount?, currency?, note?, publishedAt? }
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!id || !SAFE_ID.test(id)) return apiError(req, "无效的项目ID", "Invalid project ID");

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(req, "发布数据 JSON 格式无效", "Invalid publish metrics JSON", 400);
  }
  const parsed = parsePublishMetricsInput(body);
  if (!parsed.ok) return apiError(req, parsed.error, parsed.error, 400);
  const metrics = parsed.value;

  const db = getDb();
  const [project] = await db.select().from(projects).where(eq(projects.id, id));
  if (!project) return apiError(req, "项目不存在", "Project not found", 404);

  const raw = body as Record<string, unknown>;
  let style = typeof raw.style === "string" && raw.style ? raw.style.slice(0, 100) : "";
  if (!style) {
    const [s] = await db
      .select({ styleType: scriptsTable.styleType })
      .from(scriptsTable)
      .where(eq(scriptsTable.projectId, id))
      .orderBy(desc(scriptsTable.version))
      .limit(1);
    style = s?.styleType || "custom";
  }

  const category = typeof raw.category === "string" ? raw.category.slice(0, 100) : project.productCategory ?? null;
  const [row] = await db
    .insert(publishMetrics)
    .values({
      projectId: id,
      style,
      hookId: typeof raw.hookId === "string" && raw.hookId ? raw.hookId.slice(0, 100) : null,
      category,
      platform: metrics.platform,
      publishedUrl: metrics.publishedUrl,
      views: metrics.views,
      likes: metrics.likes,
      comments: metrics.comments,
      shares: metrics.shares,
      orders: metrics.orders,
      clicks: metrics.clicks,
      refunds: metrics.refunds,
      grossRevenue: metrics.grossRevenue,
      refundAmount: metrics.refundAmount,
      commissionAmount: metrics.commissionAmount,
      currency: metrics.currency,
      note: metrics.note,
      publishedAt: metrics.publishedAt,
    })
    .returning();

  return NextResponse.json({ metric: row });
}
