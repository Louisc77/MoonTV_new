/* eslint-disable @typescript-eslint/no-explicit-any, no-console */

import { NextRequest, NextResponse } from 'next/server';

import { getAuthInfoFromCookie } from '@/lib/auth';
import { API_CONFIG, getAvailableApiSites } from '@/lib/config';

export const runtime = 'edge';

interface UpstreamBrowseItem {
  vod_id?: string | number;
  vod_name?: string;
  vod_pic?: string;
  vod_year?: string | number;
  vod_remarks?: string;
  vod_content?: string;
}

interface UpstreamBrowseResponse {
  code?: number;
  page?: number;
  pagecount?: number;
  list?: UpstreamBrowseItem[];
  class?: { type_id: string; type_name: string }[];
}

export async function GET(request: NextRequest) {
  const storageType = process.env.NEXT_PUBLIC_STORAGE_TYPE || 'localstorage';
  const isLocalStorage = storageType === 'localstorage';

  let authInfo = null;
  if (!isLocalStorage) {
    authInfo = getAuthInfoFromCookie(request);
    if (!authInfo || !authInfo.username) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  }

  const { searchParams } = new URL(request.url);
  const sourceKey = (searchParams.get('source') || 'm_vod').trim();
  const category = (searchParams.get('t') || 'new').trim();
  const page = Math.max(
    1,
    Number.parseInt(searchParams.get('pg') || '1', 10) || 1
  );

  const apiSites = await getAvailableApiSites(authInfo?.username);
  const apiSite = apiSites.find((site) => site.key === sourceKey);

  if (!apiSite) {
    return NextResponse.json(
      { error: `未找到启用的源: ${sourceKey}` },
      { status: 404 }
    );
  }

  const targetUrl = `${apiSite.api}?ac=videolist&t=${encodeURIComponent(
    category
  )}&pg=${page}`;

  try {
    const response = await fetch(targetUrl, {
      headers: API_CONFIG.search.headers,
      signal: request.signal,
    });
    if (!response.ok) {
      return NextResponse.json(
        { error: `上游响应异常 (HTTP ${response.status})` },
        { status: 502 }
      );
    }

    const data = (await response.json()) as UpstreamBrowseResponse;
    const rawList = Array.isArray(data?.list) ? data.list : [];
    const items = rawList
      .filter((item) => item?.vod_id && item?.vod_name)
      .map((item) => ({
        id: String(item.vod_id),
        title: String(item.vod_name).trim(),
        poster: typeof item.vod_pic === 'string' ? item.vod_pic : '',
        year: String(item.vod_year ?? '').match(/\d{4}/)?.[0] || '',
        remarks: typeof item.vod_remarks === 'string' ? item.vod_remarks : '',
        source: apiSite.key,
        source_name: apiSite.name,
      }));

    return NextResponse.json({
      code: 1,
      page: data.page || page,
      pagecount: data.pagecount || page,
      categories: Array.isArray(data.class) ? data.class : [],
      source: apiSite.key,
      source_name: apiSite.name,
      items,
    });
  } catch (err: any) {
    console.error('获取分类列表失败:', err);
    return NextResponse.json(
      { error: err?.message || '获取分类列表失败' },
      { status: 502 }
    );
  }
}
