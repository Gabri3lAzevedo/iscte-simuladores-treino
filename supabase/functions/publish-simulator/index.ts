import { createClient } from "npm:@supabase/supabase-js@2";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUtf8(b64: string): string {
  const clean = b64.replace(/\s/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function makeSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "simulador";
}

async function ghFetch(
  path: string,
  pat: string,
  init: RequestInit = {},
): Promise<{ status: number; data: any }> {
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${pat}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "ltdia-hub-edge",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers || {}),
    },
  });

  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
}

async function createBlob(owner: string, repo: string, pat: string, contentUtf8: string): Promise<string> {
  const { status, data } = await ghFetch(`/repos/${owner}/${repo}/git/blobs`, pat, {
    method: "POST",
    body: JSON.stringify({
      content: utf8ToBase64(contentUtf8),
      encoding: "base64",
    }),
  });
  if (status >= 300 || !data?.sha) {
    throw new Error(`Falha ao criar blob no GitHub (${status}): ${data?.message || "erro"}`);
  }
  return data.sha;
}

async function readRepoJson(owner: string, repo: string, branch: string, pat: string, filePath: string): Promise<any[] | null> {
  const { status, data } = await ghFetch(
    `/repos/${owner}/${repo}/contents/${encodeURI(filePath)}?ref=${encodeURIComponent(branch)}`,
    pat,
  );
  if (status === 404) return null;
  if (status >= 300 || !data?.content) {
    throw new Error(`Falha ao ler ${filePath} no GitHub (${status}): ${data?.message || "erro"}`);
  }
  return JSON.parse(base64ToUtf8(data.content));
}

async function fileExistsInRepo(owner: string, repo: string, branch: string, pat: string, filePath: string): Promise<boolean> {
  const { status } = await ghFetch(
    `/repos/${owner}/${repo}/contents/${encodeURI(filePath)}?ref=${encodeURIComponent(branch)}`,
    pat,
  );
  return status === 200;
}

async function commitTreeChanges(
  owner: string,
  repo: string,
  branch: string,
  pat: string,
  message: string,
  treeItems: Array<{ path: string; mode: string; type: string; sha: string | null }>,
): Promise<{ commitSha: string; commitUrl: string }> {
  const refRes = await ghFetch(`/repos/${owner}/${repo}/git/ref/heads/${encodeURIComponent(branch)}`, pat);
  if (refRes.status >= 300 || !refRes.data?.object?.sha) {
    throw new Error(`Falha ao ler branch ${branch} (${refRes.status}): ${refRes.data?.message || "erro"}`);
  }
  const headSha = refRes.data.object.sha;

  const commitRes = await ghFetch(`/repos/${owner}/${repo}/git/commits/${headSha}`, pat);
  if (commitRes.status >= 300 || !commitRes.data?.tree?.sha) {
    throw new Error(`Falha ao ler commit base (${commitRes.status}).`);
  }
  const baseTreeSha = commitRes.data.tree.sha;

  const newTreeRes = await ghFetch(`/repos/${owner}/${repo}/git/trees`, pat, {
    method: "POST",
    body: JSON.stringify({
      base_tree: baseTreeSha,
      tree: treeItems,
    }),
  });
  if (newTreeRes.status >= 300 || !newTreeRes.data?.sha) {
    throw new Error(`Falha ao criar tree no GitHub (${newTreeRes.status}): ${newTreeRes.data?.message || "erro"}`);
  }

  const newCommitRes = await ghFetch(`/repos/${owner}/${repo}/git/commits`, pat, {
    method: "POST",
    body: JSON.stringify({
      message,
      tree: newTreeRes.data.sha,
      parents: [headSha],
    }),
  });
  if (newCommitRes.status >= 300 || !newCommitRes.data?.sha) {
    throw new Error(`Falha ao criar commit no GitHub (${newCommitRes.status}): ${newCommitRes.data?.message || "erro"}`);
  }

  const patchRef = await ghFetch(`/repos/${owner}/${repo}/git/refs/heads/${encodeURIComponent(branch)}`, pat, {
    method: "PATCH",
    body: JSON.stringify({ sha: newCommitRes.data.sha }),
  });
  if (patchRef.status >= 300) {
    throw new Error(`Falha ao atualizar branch ${branch} (${patchRef.status}): ${patchRef.data?.message || "erro"}`);
  }

  return {
    commitSha: newCommitRes.data.sha,
    commitUrl: `https://github.com/${owner}/${repo}/commit/${newCommitRes.data.sha}`,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Método não permitido." }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const ghPat = Deno.env.get("GH_PAT");
    const ghOwner = Deno.env.get("GH_OWNER") || "Gabri3lAzevedo";
    const ghRepo = Deno.env.get("GH_REPO") || "iscte-simuladores-treino";
    const ghBranch = Deno.env.get("GH_BRANCH") || "main";

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: "Configuração Supabase incompleta no servidor." }, 500);
    }
    if (!ghPat) {
      return jsonResponse({ error: "Segredo GH_PAT não configurado no Supabase." }, 500);
    }

    const authHeader = req.headers.get("Authorization") || "";
    const jwt = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!jwt) {
      return jsonResponse({ error: "Token de autenticação em falta." }, 401);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: userData, error: userErr } = await adminClient.auth.getUser(jwt);
    if (userErr || !userData?.user) {
      return jsonResponse({ error: "Sessão inválida ou expirada." }, 401);
    }

    const userId = userData.user.id;
    const { data: profile, error: profErr } = await adminClient
      .from("profiles")
      .select("id, role, display_name")
      .eq("id", userId)
      .single();

    if (profErr || !profile) {
      return jsonResponse({ error: "Perfil de utilizador não encontrado." }, 403);
    }

    const isAdmin = profile.role === "admin";
    const body = await req.json();
    const action = body?.action || "publish";

    // ==================== ACTION: DELETE ====================
    if (action === "delete") {
      const uc = String(body?.courseId || "").trim().toLowerCase();
      const simId = String(body?.simulatorId || "").trim();
      if (!/^[a-z0-9-]{2,20}$/.test(uc) || !simId) {
        return jsonResponse({ error: "Parâmetros de eliminação inválidos." }, 400);
      }

      const ucJsonPath = `data/${uc}.json`;
      const existingList = (await readRepoJson(ghOwner, ghRepo, ghBranch, ghPat, ucJsonPath)) || [];
      const target = existingList.find((item: any) => item?.id === simId);
      if (!target || !target.caminho) {
        return jsonResponse({ error: "Simulador não encontrado no catálogo do GitHub." }, 404);
      }

      const isOwner = Boolean(target.authorId && target.authorId === userId);
      if (!isAdmin && !isOwner) {
        return jsonResponse(
          { error: "Apenas o autor original ou o moderador podem apagar este simulador." },
          403,
        );
      }

      const updatedList = existingList.filter((item: any) => item?.id !== simId);
      const jsonBlobSha = await createBlob(ghOwner, ghRepo, ghPat, JSON.stringify(updatedList, null, 2) + "\n");

      const treeItems: Array<{ path: string; mode: string; type: string; sha: string | null }> = [
        { path: ucJsonPath, mode: "100644", type: "blob", sha: jsonBlobSha },
      ];

      if (await fileExistsInRepo(ghOwner, ghRepo, ghBranch, ghPat, target.caminho)) {
        treeItems.push({ path: target.caminho, mode: "100644", type: "blob", sha: null });
      }

      const scope = isAdmin ? "mod" : "turma";
      const commit = await commitTreeChanges(
        ghOwner,
        ghRepo,
        ghBranch,
        ghPat,
        `chore(${scope}): remover simulador ${target.titulo || simId} (por ${profile.display_name})`,
        treeItems,
      );

      return jsonResponse({
        ok: true,
        deletedId: simId,
        deletedPath: target.caminho,
        ...commit,
      });
    }

    // ==================== ACTION: PUBLISH ====================
    const uc = String(body?.uc || "").trim().toLowerCase();
    const testeFolder = String(body?.testeFolder || "").trim().toLowerCase();
    const filename = String(body?.filename || "").trim();
    const htmlContent = String(body?.htmlContent || "");
    const overwrite = Boolean(body?.overwrite);

    if (!/^[a-z0-9-]{2,20}$/.test(uc)) {
      return jsonResponse({ error: "Identificador da cadeira inválido (usa 2-20 letras/números sem espaços)." }, 400);
    }
    if (!/^[a-z0-9_-]{2,30}$/.test(testeFolder)) {
      return jsonResponse({ error: "Pasta do teste inválida (ex.: teste1, teste3, exame)." }, 400);
    }
    if (!/^[a-zA-Z0-9._-]+\.html$/.test(filename) || filename.includes("..")) {
      return jsonResponse({ error: "Nome do ficheiro inválido. Usa apenas letras, números, hífen, underscore e termina em .html." }, 400);
    }
    if (!htmlContent.trim() || htmlContent.length > 3_000_000) {
      return jsonResponse({ error: "Conteúdo HTML vazio ou superior a 3 MB." }, 400);
    }

    const relPath = `simuladores/${uc}/${testeFolder}/${filename}`;
    const ucJsonPath = `data/${uc}.json`;
    const coursesJsonPath = "data/courses.json";

    const [alreadyExists, existingUcListRaw, existingCoursesRaw] = await Promise.all([
      fileExistsInRepo(ghOwner, ghRepo, ghBranch, ghPat, relPath),
      readRepoJson(ghOwner, ghRepo, ghBranch, ghPat, ucJsonPath),
      readRepoJson(ghOwner, ghRepo, ghBranch, ghPat, coursesJsonPath),
    ]);

    const existingUcList = Array.isArray(existingUcListRaw) ? existingUcListRaw : [];
    const existingCourses = Array.isArray(existingCoursesRaw) ? existingCoursesRaw : [];

    // Apenas MOD pode criar novas cadeiras em data/courses.json
    const courseExists = existingCourses.some((c: any) => c?.id === uc);
    if (!courseExists && !isAdmin) {
      return jsonResponse({ error: "Apenas o moderador pode criar novas disciplinas." }, 403);
    }

    const prevSamePath = existingUcList.find((x: any) => x?.caminho === relPath);

    // Se já existe ficheiro no mesmo caminho, validar autoria para substituição
    if (alreadyExists || prevSamePath) {
      const isOwner = Boolean(prevSamePath?.authorId && prevSamePath.authorId === userId);
      if (!isAdmin && !isOwner) {
        return jsonResponse(
          { error: `Já existe o ficheiro "${relPath}" publicado por outro colega. Altera o nome do ficheiro para não substituir o original.` },
          403,
        );
      }
      if (!overwrite) {
        return jsonResponse(
          { error: `Já existe o ficheiro "${relPath}". Ativa "Substituir se já existir" ou muda o nome do ficheiro.` },
          409,
        );
      }
    }

    const stem = filename.replace(/\.html$/i, "");
    const meta = body?.meta || {};

    // Validar colisão de storageKey com outro simulador diferente na mesma UC
    const finalStorageKey = String(meta.storageKey || `sim_${makeSlug(uc)}_${makeSlug(stem)}`).trim();
    const keyCollision = existingUcList.find(
      (x: any) => x?.storageKey === finalStorageKey && x?.caminho !== relPath,
    );
    if (keyCollision) {
      return jsonResponse(
        {
          error: `A chave localStorage "${finalStorageKey}" já está em uso em "${keyCollision.titulo}". Altera a STORAGE_KEY no HTML antes de publicar para evitar misturar notas.`,
        },
        409,
      );
    }

    let finalId = String(meta.id || prevSamePath?.id || `${makeSlug(uc)}-${makeSlug(testeFolder)}-${makeSlug(stem)}`).trim();
    const otherIds = new Set(existingUcList.filter((x: any) => x?.caminho !== relPath).map((x: any) => x?.id));
    if (otherIds.has(finalId)) {
      let c = 2;
      while (otherIds.has(`${finalId}-${c}`)) c++;
      finalId = `${finalId}-${c}`;
    }

    // Autoria: alunos não podem falsificar o campo "autor" nem "authorId"
    const finalAuthorId = (isAdmin && prevSamePath?.authorId) ? prevSamePath.authorId : userId;
    const finalAuthorName = isAdmin
      ? String(meta.autor || profile.display_name || "Gabriel").trim()
      : String(profile.display_name || "Estudante").trim();

    const newEntry = {
      id: finalId,
      titulo: String(meta.titulo || stem).trim(),
      teste: String(meta.teste || testeFolder).trim(),
      unidades: String(meta.unidades || "").trim(),
      tipo: String(meta.tipo || "Treino").trim(),
      autor: finalAuthorName,
      authorId: finalAuthorId,
      numPerguntas: Number.isFinite(Number(meta.numPerguntas)) ? Math.max(0, Math.round(Number(meta.numPerguntas))) : 0,
      caminho: relPath,
      storageKey: finalStorageKey,
      suportaDarkMode: Boolean(meta.suportaDarkMode),
    };

    const updatedUcList = prevSamePath
      ? existingUcList.map((x: any) => (x?.caminho === relPath ? newEntry : x))
      : [...existingUcList, newEntry];

    let updatedCourses: any[] | null = null;
    let newCourseObj: any = null;
    if (!courseExists) {
      newCourseObj = {
        id: uc,
        sigla: String(body?.ucSigla || uc.toUpperCase()).trim(),
        nome: String(body?.ucNome || uc.toUpperCase()).trim(),
        semestre: String(body?.ucSemestre || "1.º Semestre").trim(),
        cor: String(body?.ucCor || "#2563eb").trim(),
        ficheiro: ucJsonPath,
      };
      updatedCourses = [...existingCourses, newCourseObj];
    }

    const [htmlBlobSha, ucJsonBlobSha, coursesBlobSha] = await Promise.all([
      createBlob(ghOwner, ghRepo, ghPat, htmlContent),
      createBlob(ghOwner, ghRepo, ghPat, JSON.stringify(updatedUcList, null, 2) + "\n"),
      updatedCourses
        ? createBlob(ghOwner, ghRepo, ghPat, JSON.stringify(updatedCourses, null, 2) + "\n")
        : Promise.resolve(null),
    ]);

    const treeItems: Array<{ path: string; mode: string; type: string; sha: string | null }> = [
      { path: relPath, mode: "100644", type: "blob", sha: htmlBlobSha },
      { path: ucJsonPath, mode: "100644", type: "blob", sha: ucJsonBlobSha },
    ];
    if (coursesBlobSha) {
      treeItems.push({ path: coursesJsonPath, mode: "100644", type: "blob", sha: coursesBlobSha });
    }

    const scope = isAdmin ? "mod" : "turma";
    const verb = alreadyExists ? "atualizar" : "publicar";
    const commitMsg = `${alreadyExists ? "chore" : "feat"}(${scope}): ${verb} ${newEntry.titulo} (${uc.toUpperCase()} · ${newEntry.teste}) por ${newEntry.autor}`;
    const commit = await commitTreeChanges(ghOwner, ghRepo, ghBranch, ghPat, commitMsg, treeItems);

    return jsonResponse({
      ok: true,
      path: relPath,
      simulator: newEntry,
      newCourse: newCourseObj,
      ...commit,
    });
  } catch (err: any) {
    return jsonResponse({ error: err?.message || "Erro interno ao publicar simulador." }, 500);
  }
});
