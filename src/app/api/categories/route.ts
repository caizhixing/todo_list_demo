import { NextResponse } from "next/server";
import { getCurrentUser } from "@/features/auth/session";
import { createCategory, listCategories } from "@/features/todos/categoryRepository";
import { validateCategoryCreate } from "@/features/todos/validation";
import { getPgErrorCode } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/categories：返回当前登录用户的全部分类及各自待办计数。 */
export async function GET() {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json({ error: "请先登录后再查看分类。" }, { status: 401 });
    }

    const categories = await listCategories(user.id);
    return NextResponse.json({ categories });
  } catch (error) {
    console.error("GET /api/categories 失败：", error);
    return NextResponse.json(
      { error: "读取分类失败，请确认 PostgreSQL 仍在运行。" },
      { status: 500 },
    );
  }
}

/** POST /api/categories：为当前用户新增分类；同用户内重名返回 409 Conflict。 */
export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "请先登录后再操作。" }, { status: 401 });
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "请求正文必须是合法的 JSON。" },
      { status: 400 },
    );
  }

  const validation = validateCategoryCreate(body);

  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  try {
    const category = await createCategory(user.id, {
      name: validation.name,
      color: validation.color,
    });
    return NextResponse.json({ category }, { status: 201 });
  } catch (error) {
    if (getPgErrorCode(error) === "23505") {
      return NextResponse.json(
        { error: `已经存在名为「${validation.name}」的分类。` },
        { status: 409 },
      );
    }

    console.error("POST /api/categories 失败：", error);
    return NextResponse.json(
      { error: "创建分类失败，请确认 PostgreSQL 仍在运行，然后重试。" },
      { status: 500 },
    );
  }
}
