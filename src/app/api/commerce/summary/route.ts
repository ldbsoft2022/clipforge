import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { projects, publishMetrics } from "@/lib/db/schema";

export async function GET() {
  try {
    const db = getDb();
    const [metrics, projectRows] = await Promise.all([
      db.select().from(publishMetrics).orderBy(desc(publishMetrics.createdAt)),
      db.select({ id: projects.id, name: projects.name, productName: projects.productName, productCategory: projects.productCategory, shopUrl: projects.shopUrl }).from(projects),
    ]);
    const projectMap = new Map(projectRows.map((p) => [p.id, p]));
    const rows = metrics.map((m) => ({ ...m, project: projectMap.get(m.projectId) ?? null }));
    const totals = rows.reduce((a, m) => ({
      views: a.views + m.views,
      clicks: a.clicks + m.clicks,
      orders: a.orders + m.orders,
      refunds: a.refunds + m.refunds,
      grossRevenue: a.grossRevenue + m.grossRevenue,
      refundAmount: a.refundAmount + m.refundAmount,
      commissionAmount: a.commissionAmount + m.commissionAmount,
    }), { views: 0, clicks: 0, orders: 0, refunds: 0, grossRevenue: 0, refundAmount: 0, commissionAmount: 0 });
    return NextResponse.json({ totals, metrics: rows });
  } catch (error) {
    console.error("读取带货收益统计失败:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "读取收益统计失败" }, { status: 500 });
  }
}
