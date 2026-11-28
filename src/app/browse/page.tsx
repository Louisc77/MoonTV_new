/* eslint-disable no-console */

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import DoubanCardSkeleton from '@/components/DoubanCardSkeleton';
import PageLayout from '@/components/PageLayout';
import VideoCard from '@/components/VideoCard';

interface CategoryOption {
  type_id: string;
  type_name: string;
}

interface BrowseItem {
  id: string;
  title: string;
  poster: string;
  year: string;
  remarks: string;
  source: string;
  source_name: string;
}

const DEFAULT_CATEGORIES: CategoryOption[] = [
  { type_id: 'new', type_name: '最近更新' },
  { type_id: 'release', type_name: '最新發行' },
  { type_id: 'today-hot', type_name: '今日熱門' },
  { type_id: 'weekly-hot', type_name: '本週熱門' },
  { type_id: 'monthly-hot', type_name: '本月熱門' },
  { type_id: 'chinese-subtitle', type_name: '中文字幕' },
  { type_id: 'uncensored-leak', type_name: '無碼流出' },
];

const SOURCE_KEY = 'm_vod';

function BrowseClient() {
  const [categories, setCategories] =
    useState<CategoryOption[]>(DEFAULT_CATEGORIES);
  const [activeCategory, setActiveCategory] = useState<string>('new');
  const [items, setItems] = useState<BrowseItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [hasMore, setHasMore] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const loadingRef = useRef<HTMLDivElement | null>(null);
  const requestGenRef = useRef<number>(0);
  const pageRef = useRef<number>(1);
  const loadingMoreLockRef = useRef<boolean>(false);

  const fetchPage = useCallback(async (category: string, page: number) => {
    const res = await fetch(
      `/api/browse?source=${encodeURIComponent(
        SOURCE_KEY
      )}&t=${encodeURIComponent(category)}&pg=${page}`
    );
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || `HTTP ${res.status}`);
    }
    return data as {
      page: number;
      pagecount: number;
      categories?: CategoryOption[];
      items: BrowseItem[];
    };
  }, []);

  const loadInitial = useCallback(
    async (category: string) => {
      const gen = ++requestGenRef.current;
      loadingMoreLockRef.current = false;
      pageRef.current = 1;
      setLoading(true);
      setIsLoadingMore(false);
      setErrorMsg('');
      setItems([]);
      setHasMore(true);

      try {
        const data = await fetchPage(category, 1);
        if (requestGenRef.current !== gen) return;
        if (Array.isArray(data.categories) && data.categories.length > 0) {
          setCategories(data.categories);
        }
        setItems(data.items);
        setHasMore(
          data.items.length > 0 && (data.page || 1) < (data.pagecount || 1)
        );
      } catch (err) {
        if (requestGenRef.current !== gen) return;
        console.error('加载 MissAV 分类失败:', err);
        setErrorMsg(err instanceof Error ? err.message : '加载失败');
        setHasMore(false);
      } finally {
        if (requestGenRef.current === gen) {
          setLoading(false);
        }
      }
    },
    [fetchPage]
  );

  useEffect(() => {
    void loadInitial(activeCategory);
  }, [activeCategory, loadInitial]);

  const loadMore = useCallback(async () => {
    if (loading || loadingMoreLockRef.current || !hasMore) return;
    const gen = requestGenRef.current;
    const nextPage = pageRef.current + 1;
    loadingMoreLockRef.current = true;
    setIsLoadingMore(true);

    try {
      const data = await fetchPage(activeCategory, nextPage);
      if (requestGenRef.current !== gen) return;
      pageRef.current = nextPage;
      setItems((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        const next = data.items.filter((x) => !seen.has(x.id));
        return [...prev, ...next];
      });
      setHasMore(
        data.items.length > 0 &&
          (data.page || nextPage) < (data.pagecount || nextPage)
      );
    } catch (err) {
      if (requestGenRef.current === gen) {
        console.error('加载更多失败:', err);
      }
    } finally {
      if (requestGenRef.current === gen) {
        loadingMoreLockRef.current = false;
        setIsLoadingMore(false);
      }
    }
  }, [activeCategory, fetchPage, hasMore, loading]);

  useEffect(() => {
    if (!hasMore || isLoadingMore || loading) return;
    const el = loadingRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          void loadMore();
        }
      },
      { rootMargin: '200px', threshold: 0.01 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, isLoadingMore, loading, items.length, loadMore]);

  return (
    <PageLayout activePath='/browse'>
      <div className='px-4 sm:px-10 py-4 sm:py-8'>
        <div className='mb-6'>
          <h1 className='text-2xl sm:text-3xl font-bold text-gray-800 dark:text-gray-200'>
            MissAV
          </h1>
          <p className='text-sm text-gray-600 dark:text-gray-400'>
            依分類瀏覽最新與熱門片單，點擊直接最高畫質播放
          </p>
        </div>

        <div className='mb-6 flex flex-wrap gap-2'>
          {categories.map((cat) => (
            <button
              key={cat.type_id}
              onClick={() => {
                if (cat.type_id !== activeCategory) {
                  setActiveCategory(cat.type_id);
                }
              }}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                activeCategory === cat.type_id
                  ? 'bg-green-600 text-white shadow-sm'
                  : 'bg-gray-200/70 text-gray-700 hover:bg-gray-300/70 dark:bg-gray-700/60 dark:text-gray-300 dark:hover:bg-gray-600/60'
              }`}
            >
              {cat.type_name}
            </button>
          ))}
        </div>

        {errorMsg && !loading && (
          <div className='mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300'>
            載入失敗：{errorMsg}
          </div>
        )}

        <div className='max-w-[95%] mx-auto'>
          <div className='grid grid-cols-3 gap-x-2 gap-y-12 sm:grid-cols-[repeat(auto-fill,minmax(160px,1fr))] sm:gap-x-8 sm:gap-y-20'>
            {loading
              ? Array.from({ length: 12 }, (_, i) => (
                  <DoubanCardSkeleton key={i} />
                ))
              : items.map((item) => (
                  <div key={item.id} className='w-full'>
                    <VideoCard
                      from='search'
                      id={item.id}
                      source={item.source}
                      source_name={item.source_name}
                      title={item.title}
                      poster={item.poster}
                      year={item.year}
                      episodes={1}
                    />
                  </div>
                ))}
          </div>

          {hasMore && !loading && (
            <div ref={loadingRef} className='mt-12 flex justify-center py-8'>
              {isLoadingMore ? (
                <div className='flex items-center gap-2'>
                  <div className='h-6 w-6 animate-spin rounded-full border-b-2 border-green-500' />
                  <span className='text-gray-600 dark:text-gray-400'>
                    載入更多中...
                  </span>
                </div>
              ) : (
                <button
                  type='button'
                  onClick={() => void loadMore()}
                  className='rounded-full bg-gray-200/80 px-6 py-2 text-sm font-medium text-gray-700 hover:bg-gray-300/80 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600'
                >
                  載入更多（目前 {items.length} 部）
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </PageLayout>
  );
}

export default function BrowsePage() {
  return <BrowseClient />;
}
