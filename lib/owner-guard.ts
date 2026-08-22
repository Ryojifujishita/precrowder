import { notFound } from 'next/navigation';
import { getStore, type Store } from './store.ts';
import type { Project } from './types.ts';
import { getAuthedUser } from './supabase/server.ts';

/**
 * `/owner/[id]/*` 配下の共通ガード。
 * 案件が存在しない、またはログインユーザーが所有者でない場合は notFound() を投げる。
 * 他人の案件IDが分かっても中身を推測させないため、権限エラーと未存在を区別しない。
 */
export async function requireOwnedProject(id: string): Promise<{ store: Store; project: Project }> {
  const store = getStore();
  const project = store.projects.find((p) => p.id === id);
  if (!project) notFound();

  const user = await getAuthedUser();
  if (!user || project.ownerId !== user.id) notFound();

  return { store, project };
}
