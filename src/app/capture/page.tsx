"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Camera,
  Sparkles,
  ShieldCheck,
  AlertTriangle,
  GitBranch,
  BookmarkPlus,
  CheckCircle2,
  XCircle,
  Upload,
  ArrowRight,
  Eraser,
  ScanText,
} from "lucide-react";
import { usePlatform } from "@/components/PlatformProvider";
import { MathText } from "@/components/MathText";
import type { LocaleCode, SubjectId } from "@/types/taxonomy";
import type { SmartCaptureAnalysisResult } from "@/lib/engines/smart-capture-and-paper";
import { getLocalizedPrivacyRegime } from "@/lib/engines/privacy-shield";
import { gradeQuestionResponse } from "@/lib/engines/grader";
import {
  COMMON_COPY,
  localizeChoice,
  localizeExplanation,
  localizePrompt,
  localizeSvgDiagram,
  uiPick,
} from "@/lib/i18n";
import {
  CAPTURE_COPY,
  getCaptureSamplePresets,
} from "@/lib/i18n/copy-capture-clearance-auth";

export default function SmartCapturePage() {
  const {
    data,
    loading,
    locale,
    regionCode,
    bilingual,
    activeStudentId,
    activeStudent,
    pick,
    localizePlain,
    userName,
    refreshData,
  } = usePlatform();

  const presets = useMemo(() => getCaptureSamplePresets(locale), [locale]);

  const [selectedPresetIdx, setSelectedPresetIdx] = useState<number | null>(0);
  const [isOcrGenerated, setIsOcrGenerated] = useState<boolean>(false);
  const [userEditedStem, setUserEditedStem] = useState<boolean>(false);

  const [subjectHint, setSubjectHint] = useState<SubjectId | "all">(
    presets[0]?.subject ?? "all"
  );
  const [rawQuestionText, setRawQuestionText] = useState<string>(
    presets[0]?.stem ?? ""
  );
  const [studentWrongAnswer, setStudentWrongAnswer] = useState<string>(
    presets[0]?.wrongAns ?? ""
  );
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [uploadSeq, setUploadSeq] = useState<number>(0);
  const [imageFileName, setImageFileName] = useState<string>("");
  const [ocrLoading, setOcrLoading] = useState<boolean>(false);
  const [ocrProvider, setOcrProvider] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImgRef = useRef<HTMLImageElement | null>(null);
  const loadSeqRef = useRef<number>(0);
  const isDrawingRef = useRef<boolean>(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const undoStackRef = useRef<ImageData[]>([]);
  const totalStrokeCountRef = useRef<number>(0);
  const [hasClientMask, setHasClientMask] = useState<boolean>(false);
  const [canUndoMask, setCanUndoMask] = useState<boolean>(false);

  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<SmartCaptureAnalysisResult | null>(null);
  const [shieldInfo, setShieldInfo] = useState<{
    sanitizedText: string;
    redactedTypes: string[];
    regulation: string;
    anonToken: string;
  } | null>(null);

  const [saving, setSaving] = useState(false);
  const [savedWqId, setSavedWqId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [twinTryInput, setTwinTryInput] = useState<string>("");
  const [twinFeedback, setTwinFeedback] = useState<"idle" | "right" | "wrong">(
    "idle"
  );

  const executeAnalyze = useCallback(
    async (params: {
      stem: string;
      wrongAns: string;
      targetLocale: LocaleCode;
      preferredSubj: SubjectId | "all";
    }) => {
      if (params.stem.trim().length < 3) return;
      setAnalyzing(true);
      setErrorBanner(null);
      setSavedWqId(null);
      setTwinFeedback("idle");
      setTwinTryInput("");
      try {
        const res = await fetch("/api/capture", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "analyze",
            rawQuestionText: params.stem,
            studentWrongAnswer: params.wrongAns,
            studentId: activeStudentId,
            regionCode,
            locale: params.targetLocale,
            preferredSubjectId: params.preferredSubj,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.ok) {
          const prefix = uiPick(
            params.targetLocale,
            COMMON_COPY.requestFailedPrefix
          );
          const sep = prefix.endsWith(" ") ? "" : " ";
          setErrorBanner(
            `${prefix}${sep}${String(json?.error || res.statusText || res.status)}`
          );
          return;
        }
        setResult(json.analysis as SmartCaptureAnalysisResult);
        setShieldInfo(json.privacyShield);
        await refreshData();
      } catch (err) {
        const prefix = uiPick(
          params.targetLocale,
          COMMON_COPY.requestFailedPrefix
        );
        const sep = prefix.endsWith(" ") ? "" : " ";
        setErrorBanner(
          `${prefix}${sep}${(err as Error)?.message || "Error"}`
        );
      } finally {
        setAnalyzing(false);
      }
    },
    [activeStudentId, regionCode, refreshData]
  );

  // Sync preset / OCR text whenever UI locale changes (if unedited by user),
  // and re-localize active attribution result if already open.
  const prevLocaleRef = useRef<LocaleCode>(locale);
  useEffect(() => {
    let nextStem = rawQuestionText;
    let nextWrong = studentWrongAnswer;

    if (!userEditedStem) {
      if (isOcrGenerated && imageFileName) {
        nextStem = CAPTURE_COPY.ocrSimulatedStem(imageFileName, locale);
        setRawQuestionText(nextStem);
      } else if (selectedPresetIdx !== null) {
        const localizedPresets = getCaptureSamplePresets(locale);
        const target = localizedPresets[selectedPresetIdx];
        if (target) {
          nextStem = target.stem;
          nextWrong = target.wrongAns;
          setRawQuestionText(nextStem);
          setStudentWrongAnswer(nextWrong);
        }
      }
    }

    if (prevLocaleRef.current !== locale) {
      prevLocaleRef.current = locale;
      setErrorBanner(null);
      if (result !== null) {
        void executeAnalyze({
          stem: nextStem,
          wrongAns: nextWrong,
          targetLocale: locale,
          preferredSubj: subjectHint,
        });
      }
    }
  }, [
    locale,
    selectedPresetIdx,
    isOcrGenerated,
    imageFileName,
    userEditedStem,
    rawQuestionText,
    studentWrongAnswer,
    result,
    subjectHint,
    executeAnalyze,
  ]);

  const drawImageOntoCanvas = useCallback((dataUrl: string) => {
    const seq = ++loadSeqRef.current;
    const img = new Image();
    img.onload = () => {
      if (seq !== loadSeqRef.current) return;
      loadedImgRef.current = img;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const natW = Math.max(1, img.naturalWidth);
      const natH = Math.max(1, img.naturalHeight);
      const maxWidth = 640;
      const maxHeight = 640;
      let scale = Math.min(1, maxWidth / natW, maxHeight / natH);
      if (natW * scale < 120 && natH * (120 / natW) <= maxHeight) {
        scale = 120 / natW;
      }
      canvas.width = Math.max(1, Math.round(natW * scale));
      canvas.height = Math.max(1, Math.round(natH * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      undoStackRef.current = [];
      totalStrokeCountRef.current = 0;
      setHasClientMask(false);
      setCanUndoMask(false);
    };
    img.src = dataUrl;
  }, []);

  useEffect(() => {
    if (imagePreviewUrl) {
      drawImageOntoCanvas(imagePreviewUrl);
    }
  }, [imagePreviewUrl, uploadSeq, drawImageOntoCanvas]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const snapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
    undoStackRef.current = [...undoStackRef.current.slice(-14), snapshot];
    totalStrokeCountRef.current += 1;
    setCanUndoMask(true);
    setHasClientMask(true);
    isDrawingRef.current = true;
    const pt = getCanvasPoint(e);
    lastPointRef.current = pt;
    const radius = Math.max(8, Math.round(canvas.height * 0.03));
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
    ctx.fill();
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const pt = getCanvasPoint(e);
    const prev = lastPointRef.current ?? pt;
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = Math.max(16, Math.round(canvas.height * 0.06));
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPointRef.current = pt;
  };

  const handleCanvasPointerUp = () => {
    isDrawingRef.current = false;
    lastPointRef.current = null;
  };

  const undoLastMaskStroke = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || undoStackRef.current.length === 0) return;
    const prev = undoStackRef.current.pop();
    if (prev) {
      ctx.putImageData(prev, 0, 0);
    }
    totalStrokeCountRef.current = Math.max(0, totalStrokeCountRef.current - 1);
    setCanUndoMask(undoStackRef.current.length > 0);
    setHasClientMask(totalStrokeCountRef.current > 0);
  };

  const clearPrivacyMask = () => {
    if (imagePreviewUrl) {
      drawImageOntoCanvas(imagePreviewUrl);
    }
  };

  const runVisionOcr = async (overrideDataUrl?: string, overrideName?: string) => {
    if (!hasClientMask && !overrideDataUrl && typeof window !== "undefined") {
      const confirmed = window.confirm(pick(CAPTURE_COPY.unmaskedConfirmPrompt));
      if (!confirmed) return;
    }

    const canvas = canvasRef.current;
    const maskedDataUrl =
      overrideDataUrl ??
      (canvas ? canvas.toDataURL("image/jpeg", 0.88) : imagePreviewUrl);
    if (!maskedDataUrl) return;

    setOcrLoading(true);
    setErrorBanner(null);
    try {
      const res = await fetch("/api/capture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ocr_image",
          imageDataUrl: maskedDataUrl,
          fileName: overrideName ?? imageFileName,
          studentId: activeStudentId,
          regionCode,
          locale,
          preferredSubjectId: subjectHint,
          clientHeaderMasked: hasClientMask,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        const prefix = pick(COMMON_COPY.requestFailedPrefix);
        const sep = prefix.endsWith(" ") ? "" : " ";
        setErrorBanner(
          `${prefix}${sep}${String(json?.error || res.statusText || res.status)}`
        );
        return;
      }
      setRawQuestionText(String(json.stemText ?? ""));
      if (json.wrongAnswer) {
        setStudentWrongAnswer(String(json.wrongAnswer));
      }
      if (json.detectedSubjectId) {
        setSubjectHint(json.detectedSubjectId as SubjectId);
      }
      setOcrProvider(String(json.provider ?? "local_demo_ocr"));
      setShieldInfo(json.privacyShield ?? null);
      setSelectedPresetIdx(null);
      setIsOcrGenerated(json.provider === "local_demo_ocr");
      setUserEditedStem(json.provider !== "local_demo_ocr");
    } catch (err) {
      const prefix = pick(COMMON_COPY.requestFailedPrefix);
      const sep = prefix.endsWith(" ") ? "" : " ";
      setErrorBanner(
        `${prefix}${sep}${(err as Error)?.message || "Error"}`
      );
    } finally {
      setOcrLoading(false);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFileName(file.name);
    setOcrProvider(null);
    setErrorBanner(null);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      // Render strictly locally on <canvas> first so the minor or parent can mask header PII
      // BEFORE any image bytes leave the browser!
      setImagePreviewUrl(dataUrl);
      setUploadSeq((s) => s + 1);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const runAnalyze = async () => {
    await executeAnalyze({
      stem: rawQuestionText,
      wrongAns: studentWrongAnswer,
      targetLocale: locale,
      preferredSubj: subjectHint,
    });
  };

  const handleSaveToWrongBook = async () => {
    if (!result) return;
    setSaving(true);
    setErrorBanner(null);
    try {
      const res = await fetch("/api/capture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_to_wrong_book",
          studentId: activeStudentId,
          regionCode,
          locale,
          topicId: result.matchedPrimary.topicId,
          canonicalSnapshot: result.canonicalSnapshot,
          wrongUserAnswer:
            studentWrongAnswer.trim() ||
            pick(CAPTURE_COPY.noRecordedWrongAnswer),
          misconceptionTag: result.detectedMisconception.tag,
          misconceptionLabel: result.detectedMisconception.label,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        const prefix = pick(COMMON_COPY.requestFailedPrefix);
        const sep = prefix.endsWith(" ") ? "" : " ";
        setErrorBanner(
          `${prefix}${sep}${String(json?.error || res.statusText || res.status)}`
        );
        return;
      }
      setSavedWqId(json.wrongQuestionId as string);
      await refreshData();
    } catch (err) {
      const prefix = pick(COMMON_COPY.requestFailedPrefix);
      const sep = prefix.endsWith(" ") ? "" : " ";
      setErrorBanner(
        `${prefix}${sep}${(err as Error)?.message || "Error"}`
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="p-12 text-center text-slate-400">
        {pick(CAPTURE_COPY.loading)}
      </div>
    );
  }

  const studentDisplayName = activeStudent ? userName(activeStudent) : "";
  const localizedRegime = getLocalizedPrivacyRegime(regionCode, locale);
  const localizedTwinSvg = result
    ? localizeSvgDiagram(result.twinVariant.svgDiagram, locale, regionCode)
    : undefined;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white sm:text-2xl flex items-center gap-2">
            <Camera className="h-6 w-6 text-indigo-400" />
            <span>{pick(CAPTURE_COPY.title)}</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {CAPTURE_COPY.subtitle(regionCode, locale)}
          </p>
        </div>
        <Link
          href="/wrong-book"
          className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/40 bg-violet-500/15 px-3.5 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
        >
          <span>
            {CAPTURE_COPY.viewWrongBookLink(studentDisplayName, locale)}
          </span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {errorBanner && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs font-semibold text-rose-200"
        >
          <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorBanner}</span>
        </div>
      )}

      {/* Quick Preset Strip */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-2.5">
        <div className="text-xs font-semibold text-slate-300">
          {pick(CAPTURE_COPY.presetStripTitle)}
        </div>
        <div className="flex flex-wrap gap-2">
          {presets.map((preset, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setSelectedPresetIdx(idx);
                setIsOcrGenerated(false);
                setUserEditedStem(false);
                setSubjectHint(preset.subject);
                setRawQuestionText(preset.stem);
                setStudentWrongAnswer(preset.wrongAns);
                setResult(null);
                setShieldInfo(null);
                setSavedWqId(null);
                setErrorBanner(null);
              }}
              className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                selectedPresetIdx === idx && !userEditedStem
                  ? "border-indigo-400 bg-indigo-500/15 text-indigo-100"
                  : "border-slate-700 bg-slate-950/90 text-slate-200 hover:border-indigo-400 hover:text-indigo-200"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 5 Cols: Capture Input Form */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-slate-900/75 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white">
              {pick(CAPTURE_COPY.step1Title)}
            </h2>
            <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 text-[11px] font-semibold text-indigo-300">
              {CAPTURE_COPY.activePersonaBadge(
                activeStudent?.avatarEmoji ?? "",
                studentDisplayName,
                regionCode,
                locale
              )}
            </span>
          </div>

          {/* Photo / Screenshot Upload */}
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-slate-700 bg-slate-950/70 px-4 py-3 text-xs text-slate-300 hover:border-indigo-400 transition">
            <div className="flex items-center gap-2.5">
              <Upload className="h-4 w-4 shrink-0 text-indigo-400" />
              <span>
                {imageFileName
                  ? CAPTURE_COPY.uploadedImageStatus(imageFileName, locale)
                  : pick(CAPTURE_COPY.uploadPrompt)}
              </span>
            </div>
            <span className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 shrink-0">
              {pick(CAPTURE_COPY.chooseImageBtn)}
            </span>
            <input
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
          </label>

          {imagePreviewUrl && (
            <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 space-y-2.5">
              <p className="text-[11px] text-emerald-300/90 leading-relaxed">
                {pick(CAPTURE_COPY.privacyBrushHint)}
              </p>
              <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-900/80 flex justify-center p-1">
                <canvas
                  ref={canvasRef}
                  aria-label={pick(CAPTURE_COPY.previewAlt)}
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={handleCanvasPointerUp}
                  onPointerCancel={handleCanvasPointerUp}
                  className="max-h-56 max-w-full h-auto w-auto block cursor-crosshair touch-none"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={undoLastMaskStroke}
                    disabled={!canUndoMask}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:border-slate-500 disabled:opacity-40"
                  >
                    <span>{pick(CAPTURE_COPY.undoMaskBtn)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={clearPrivacyMask}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:border-slate-500"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    <span>{pick(CAPTURE_COPY.clearMaskBtn)}</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => void runVisionOcr()}
                  disabled={ocrLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600/90 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  <ScanText className="h-3.5 w-3.5" />
                  <span>
                    {ocrLoading
                      ? pick(CAPTURE_COPY.runningVisionOcrBtn)
                      : pick(CAPTURE_COPY.runVisionOcrBtn)}
                  </span>
                </button>
              </div>
              {ocrProvider && (
                <div className="text-[10px] font-mono text-indigo-300">
                  ✨ {CAPTURE_COPY.ocrProviderBadge(ocrProvider, locale)}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                {pick(CAPTURE_COPY.subjectScopeLabel)}
              </label>
              <select
                value={subjectHint}
                onChange={(e) =>
                  setSubjectHint(e.target.value as SubjectId | "all")
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
              >
                <option value="all">{pick(CAPTURE_COPY.allSubjectsOption)}</option>
                {data.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.icon} {localizePlain(s.name)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                {pick(CAPTURE_COPY.wrongAttemptLabel)}
              </label>
              <input
                type="text"
                value={studentWrongAnswer}
                onChange={(e) => {
                  setUserEditedStem(true);
                  setStudentWrongAnswer(e.target.value);
                }}
                placeholder={pick(CAPTURE_COPY.wrongAttemptPlaceholder)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              {pick(CAPTURE_COPY.stemLabel)}
            </label>
            <textarea
              rows={5}
              value={rawQuestionText}
              onChange={(e) => {
                setUserEditedStem(true);
                setRawQuestionText(e.target.value);
              }}
              placeholder={pick(CAPTURE_COPY.stemPlaceholder)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs leading-relaxed text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => void runAnalyze()}
            disabled={analyzing || rawQuestionText.trim().length < 3}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-3 text-xs font-bold text-white shadow-lg shadow-indigo-600/20 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            <span>
              {analyzing
                ? pick(CAPTURE_COPY.analyzingBtn)
                : pick(CAPTURE_COPY.runAnalyzeBtn)}
            </span>
          </button>
        </div>

        {/* Right 7 Cols: Attribution Output + Privacy Audit + Twin Arena */}
        <div className="lg:col-span-7 space-y-4">
          {!result ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-10 text-center space-y-3">
              <Camera className="h-10 w-10 text-indigo-400 mx-auto opacity-80" />
              <div className="text-sm font-bold text-white">
                {pick(CAPTURE_COPY.waitingTitle)}
              </div>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                {CAPTURE_COPY.waitingBody(regionCode, locale)}
              </p>
            </div>
          ) : (
            <>
              {/* Privacy Shield Verification Banner */}
              {shieldInfo && (
                <div className="rounded-2xl border border-emerald-500/35 bg-emerald-950/20 p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold text-emerald-300">
                      <ShieldCheck className="h-4 w-4" />
                      {CAPTURE_COPY.shieldActiveBanner(
                        localizedRegime.regulationName,
                        locale
                      )}
                    </span>
                    <span className="font-mono text-[11px] text-emerald-200/90">
                      {CAPTURE_COPY.anonTokenLabel(shieldInfo.anonToken, locale)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 font-mono bg-slate-950/80 rounded-lg px-3 py-2 break-words">
                    {CAPTURE_COPY.sanitizedPayloadLabel(
                      shieldInfo.sanitizedText,
                      locale
                    )}
                  </p>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    {shieldInfo.redactedTypes.length > 0 ? (
                      shieldInfo.redactedTypes.map((rt) => (
                        <span
                          key={rt}
                          className="rounded-md bg-emerald-500/20 border border-emerald-500/40 px-2 py-0.5 text-emerald-200 font-semibold"
                        >
                          {CAPTURE_COPY.redactedFieldBadge(rt, locale)}
                        </span>
                      ))
                    ) : (
                      <span className="text-slate-400">
                        {pick(CAPTURE_COPY.noPiiDetectedNote)}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Matched Canonical Node & Upstream Root Causes */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-indigo-500/20 border border-indigo-500/40 px-2 py-0.5 font-mono text-xs font-bold text-indigo-300">
                        {result.matchedPrimary.standardCode}
                      </span>
                      <span className="text-xs text-slate-400">
                        {regionCode} · {result.matchedPrimary.localStageLabel} ·{" "}
                        {result.matchedPrimary.localChapterTitle}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-lg font-bold text-white">
                      {pick(CAPTURE_COPY.matchedSkillPrefix)}
                      {result.matchedPrimary.title}
                    </h3>
                  </div>

                  <span className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-xs font-bold text-emerald-300">
                    {CAPTURE_COPY.confidenceBadge(
                      Math.round(result.matchedPrimary.confidence * 100),
                      locale
                    )}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-slate-300">
                  {result.analysisSummary}
                </p>

                {/* Misconception Diagnosis */}
                <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3.5 space-y-1 text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-amber-300">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      {pick(CAPTURE_COPY.detectedMisconceptionPrefix)}
                      {result.detectedMisconception.label} (
                      <code>{result.detectedMisconception.tag}</code>)
                    </span>
                  </div>
                  <p className="text-slate-300">
                    {pick(CAPTURE_COPY.remediationTipPrefix)}
                    <MathText text={result.detectedMisconception.remediationTip} />
                  </p>
                </div>

                {/* Upstream DAG Root Causes */}
                {result.upstreamRootCauses.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                      <GitBranch className="h-4 w-4 text-indigo-400" />
                      <span>{pick(CAPTURE_COPY.upstreamChainTitle)}</span>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {result.upstreamRootCauses.map((up) => (
                        <Link
                          key={up.topicId}
                          href={`/diagnose?topic=${up.topicId}`}
                          className="rounded-xl border border-slate-700/80 bg-slate-950/80 p-3 hover:border-indigo-400 transition block space-y-1"
                        >
                          <div className="flex items-center justify-between text-[11px]">
                            <span
                              className={`rounded px-1.5 py-0.5 font-semibold ${
                                up.relationType === "cross_subject"
                                  ? "bg-pink-500/20 text-pink-300 border border-pink-500/30"
                                  : "bg-indigo-500/20 text-indigo-300"
                              }`}
                            >
                              {up.relationType === "cross_subject"
                                ? pick(CAPTURE_COPY.crossSubjectBadge)
                                : pick(CAPTURE_COPY.directPrereqBadge)}
                            </span>
                            <span className="font-mono text-slate-400">
                              {up.standardCode}
                            </span>
                          </div>
                          <div className="text-xs font-bold text-white">
                            {up.title}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {up.reason}
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {/* Save to FSRS Wrong-Book Action */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
                  {savedWqId ? (
                    <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-400">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        {pick(CAPTURE_COPY.savedPrefix)}
                        <code>{savedWqId}</code>
                        {pick(CAPTURE_COPY.savedSuffix)}
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleSaveToWrongBook()}
                      disabled={saving}
                      className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-50"
                    >
                      <BookmarkPlus className="h-4 w-4" />
                      <span>{pick(CAPTURE_COPY.saveToWrongBookBtn)}</span>
                    </button>
                  )}

                  <Link
                    href={`/explore?topic=${result.matchedPrimary.topicId}`}
                    className="text-xs font-semibold text-indigo-300 hover:underline"
                  >
                    {pick(CAPTURE_COPY.exploreNodeLink)}
                  </Link>
                </div>
              </div>

              {/* Instant Twin-Variant Verification Card */}
              <div className="rounded-2xl border border-violet-500/30 bg-slate-900/80 p-5 space-y-3">
                <div className="text-xs font-bold text-violet-300">
                  {pick(CAPTURE_COPY.instantTwinTitle)}
                </div>
                <div className="text-sm font-semibold text-white whitespace-pre-line">
                  <MathText
                    text={localizePrompt(result.twinVariant, locale, bilingual)}
                  />
                </div>
                {localizedTwinSvg && (
                  <div
                    className="flex justify-center rounded-xl border border-slate-800 bg-slate-950 p-3"
                    dangerouslySetInnerHTML={{
                      __html: localizedTwinSvg,
                    }}
                  />
                )}
                {result.twinVariant.choices ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {result.twinVariant.choices.map((ch) => (
                      <button
                        key={ch.key}
                        type="button"
                        onClick={() => {
                          setTwinTryInput(ch.key);
                          setTwinFeedback(
                            ch.key === result.twinVariant.answer
                              ? "right"
                              : "wrong"
                          );
                        }}
                        className="rounded-xl border border-slate-700 bg-slate-950 p-2.5 text-left text-xs text-white hover:border-violet-400"
                      >
                        <strong className="text-violet-300 mr-2">
                          {ch.key}.
                        </strong>
                        <MathText
                          text={localizeChoice(ch, locale, bilingual)}
                        />
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={twinTryInput}
                      onChange={(e) => setTwinTryInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          const ok = gradeQuestionResponse(
                            result.twinVariant,
                            twinTryInput
                          ).isCorrect;
                          setTwinFeedback(ok ? "right" : "wrong");
                        }
                      }}
                      placeholder={pick(CAPTURE_COPY.instantTwinPlaceholder)}
                      className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const ok = gradeQuestionResponse(
                          result.twinVariant,
                          twinTryInput
                        ).isCorrect;
                        setTwinFeedback(ok ? "right" : "wrong");
                      }}
                      className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white hover:bg-violet-500"
                    >
                      {pick(CAPTURE_COPY.checkTwinBtn)}
                    </button>
                  </div>
                )}

                {twinFeedback === "right" && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-3 text-xs text-emerald-300">
                    {pick(CAPTURE_COPY.twinRightPrefix)}
                    <MathText
                      text={localizeExplanation(
                        result.twinVariant,
                        locale,
                        bilingual
                      )}
                    />
                  </div>
                )}
                {twinFeedback === "wrong" && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-200">
                    {CAPTURE_COPY.twinWrongPrefix(
                      result.twinVariant.answer,
                      locale
                    )}
                    <MathText
                      text={localizeExplanation(
                        result.twinVariant,
                        locale,
                        bilingual
                      )}
                    />
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
