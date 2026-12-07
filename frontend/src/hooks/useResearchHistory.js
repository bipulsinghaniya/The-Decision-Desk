import { useCallback, useEffect, useRef, useState } from "react";
import { getResearchHistory } from "../services/researchService.js";
import {
  DEFAULT_PAGE_SIZE,
  normalizeHistoryReport,
} from "../utils/historyUtils.js";

const AUTO_REFRESH_INTERVAL = 10000;

export function useResearchHistory({
  initialPage = 1,
  limit = DEFAULT_PAGE_SIZE,
  fetchHistory = getResearchHistory,
} = {}) {
  const [reports, setReports] = useState([]);
  const [page, setPage] = useState(initialPage);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const hasLoadedOnceRef = useRef(false);
  const requestSeqRef = useRef(0);
  const activeControllerRef = useRef(null);

  const loadHistory = useCallback(
    async (targetPage, { silent = false } = {}) => {
      const seq = ++requestSeqRef.current;

      if (activeControllerRef.current) {
        activeControllerRef.current.abort();
      }

      const controller = new AbortController();
      activeControllerRef.current = controller;

      if (!hasLoadedOnceRef.current && !silent) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      setError(null);

      try {
        const res = await fetchHistory({
          page: targetPage,
          limit,
          signal: controller.signal,
        });

        if (seq !== requestSeqRef.current || controller.signal.aborted) {
          return;
        }

        const rawList = Array.isArray(res?.data) ? res.data : [];
        const normalized = rawList
          .map(normalizeHistoryReport)
          .filter(Boolean);

        const pagination = res?.pagination || {};
        hasLoadedOnceRef.current = true;
        setReports(normalized);
        setTotal(
          Number.isSafeInteger(pagination.total)
            ? pagination.total
            : normalized.length
        );
        setTotalPages(
          Number.isSafeInteger(pagination.totalPages)
            ? pagination.totalPages
            : 0
        );
      } catch (err) {
        if (
          err?.name === "AbortError" ||
          err?.name === "CanceledError" ||
          err?.code === "ERR_CANCELED" ||
          controller.signal.aborted
        ) {
          return;
        }

        if (seq !== requestSeqRef.current) {
          return;
        }

        const status = err?.response?.status;
        if (!err?.response) {
          setError("Unable to connect to the server.");
        } else if (status === 401) {
          setError("Your session has expired. Please sign in again.");
        } else {
          setError("Unable to load research history.");
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [fetchHistory, limit]
  );

  useEffect(() => {
    loadHistory(page);

    return () => {
      if (activeControllerRef.current) {
        activeControllerRef.current.abort();
      }
    };
  }, [loadHistory, page]);

  const hasRunning = reports.some((r) => r.executionStatus === "RUNNING");

  useEffect(() => {
    if (!hasRunning) {
      return undefined;
    }

    const timer = setTimeout(() => {
      loadHistory(page, { silent: true });
    }, AUTO_REFRESH_INTERVAL);

    return () => clearTimeout(timer);
  }, [hasRunning, loadHistory, page, reports]);

  const refresh = useCallback(() => {
    return loadHistory(page, { silent: hasLoadedOnceRef.current });
  }, [loadHistory, page]);

  const changePage = useCallback((nextPage) => {
    if (!Number.isSafeInteger(nextPage) || nextPage < 1) {
      return;
    }
    setPage(nextPage);
  }, []);

  return {
    reports,
    loading,
    refreshing,
    error,
    page,
    limit,
    total,
    totalPages,
    hasRunning,
    refresh,
    setPage: changePage,
  };
}
