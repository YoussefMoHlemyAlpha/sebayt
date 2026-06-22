'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/400-italic.css';
import '@fontsource/inter/600-italic.css';
import '@fontsource/inter/700-italic.css';
import '@fontsource/montserrat/400.css';
import '@fontsource/montserrat/600.css';
import '@fontsource/montserrat/700.css';
import '@fontsource/montserrat/400-italic.css';
import '@fontsource/montserrat/600-italic.css';
import '@fontsource/montserrat/700-italic.css';
import '@fontsource/lora/400.css';
import '@fontsource/lora/600.css';
import '@fontsource/lora/700.css';
import '@fontsource/lora/400-italic.css';
import '@fontsource/lora/600-italic.css';
import '@fontsource/lora/700-italic.css';
import '@fontsource/playfair-display/400.css';
import '@fontsource/playfair-display/600.css';
import '@fontsource/playfair-display/700.css';
import '@fontsource/playfair-display/400-italic.css';
import '@fontsource/playfair-display/600-italic.css';
import '@fontsource/playfair-display/700-italic.css';
import '@fontsource/great-vibes/400.css';
import '@fontsource/noto-sans-arabic/400.css';
import '@fontsource/noto-sans-arabic/600.css';
import '@fontsource/noto-sans-arabic/700.css';
import '@fontsource/noto-naskh-arabic/400.css';
import '@fontsource/noto-naskh-arabic/600.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { inputClassName } from '@/components/dashboard/formStyles';
import { getUploadUrl } from '@/lib/api';

const FIELD_KEYS = [
  'Student Name',
  'Course Title',
  'Date',
  'Instructor Name',
  'Certificate ID',
  'QR Code'
];

const FIELD_PREVIEWS = {
  'Student Name': 'Ada Lovelace',
  'Course Title': 'Course title',
  Date: 'June 21, 2026',
  'Instructor Name': 'Instructor name',
  'Certificate ID': 'CERT-0000-0000',
  'QR Code': 'QR'
};

const FONT_GROUPS = [
  {
    label: 'Modern',
    fonts: ['Inter', 'Montserrat', 'Helvetica']
  },
  {
    label: 'Elegant',
    fonts: ['Playfair Display', 'Lora', 'Times Roman']
  },
  {
    label: 'Decorative',
    fonts: ['Great Vibes']
  },
  {
    label: 'Arabic',
    fonts: ['Noto Sans Arabic', 'Noto Naskh Arabic']
  },
  {
    label: 'Technical',
    fonts: ['Courier']
  }
];

const TYPOGRAPHY_PRESETS = [
  {
    label: 'Elegant name',
    description: 'Formal and celebratory',
    style: {
      fontFamily: 'Great Vibes',
      fontSize: 52,
      fontWeight: 400,
      fontStyle: 'normal',
      letterSpacing: 0,
      textTransform: 'none'
    }
  },
  {
    label: 'Classic title',
    description: 'Editorial and authoritative',
    style: {
      fontFamily: 'Playfair Display',
      fontSize: 34,
      fontWeight: 700,
      fontStyle: 'normal',
      letterSpacing: 0.5,
      textTransform: 'none'
    }
  },
  {
    label: 'Modern heading',
    description: 'Clean and confident',
    style: {
      fontFamily: 'Montserrat',
      fontSize: 28,
      fontWeight: 700,
      fontStyle: 'normal',
      letterSpacing: 1,
      textTransform: 'uppercase'
    }
  },
  {
    label: 'Supporting text',
    description: 'Quiet and highly readable',
    style: {
      fontFamily: 'Inter',
      fontSize: 16,
      fontWeight: 400,
      fontStyle: 'normal',
      letterSpacing: 0,
      textTransform: 'none'
    }
  }
];
const DEFAULT_WIDTH = 1200;
const DEFAULT_HEIGHT = 850;

const emptyField = (index = 0) => ({
  fieldKey: index === 0 ? 'Student Name' : 'Course Title',
  xPosition: DEFAULT_WIDTH / 2,
  yPosition: 300 + index * 70,
  fontSize: index === 0 ? 42 : 24,
  fontColor: '#111827',
  fontFamily: 'Inter',
  alignment: 'center',
  fontWeight: index === 0 ? 700 : 400,
  fontStyle: 'normal',
  underline: false,
  letterSpacing: 0,
  textTransform: 'none'
});

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const NORMAL_ONLY_FONTS = ['Great Vibes', 'Noto Sans Arabic', 'Noto Naskh Arabic'];

const transformPreviewText = (text, transform) => {
  if (transform === 'uppercase') return text.toUpperCase();
  if (transform === 'lowercase') return text.toLowerCase();
  if (transform === 'capitalize') {
    return text.replace(/\b\w/g, (character) => character.toUpperCase());
  }
  return text;
};

const normalizeImageToPng = (file) =>
  new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Choose an image file'));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');

      if (!context) {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('This browser could not process the image'));
        return;
      }

      // A white base keeps transparent artwork predictable in PDF viewers.
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0);
      const dataUrl = canvas.toDataURL('image/png');
      URL.revokeObjectURL(objectUrl);
      resolve({ dataUrl, width: canvas.width, height: canvas.height });
    };

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('The selected image could not be opened'));
    };

    image.src = objectUrl;
  });

export default function CertificateTemplateForm({
  lmsId,
  initialValues,
  onSubmit,
  submitLabel,
  cancelHref
}) {
  const canvasFrameRef = useRef(null);
  const dragStateRef = useRef(null);
  const [step, setStep] = useState(1);
  const [name, setName] = useState(() => initialValues?.name || '');
  const [backgroundUrl, setBackgroundUrl] = useState(() => initialValues?.backgroundUrl || '');
  const [dimensions, setDimensions] = useState(() => ({
    width: initialValues?.dimensions?.width || DEFAULT_WIDTH,
    height: initialValues?.dimensions?.height || DEFAULT_HEIGHT
  }));
  const [certificateFields, setCertificateFields] = useState(() =>
    initialValues?.certificateFields?.length ? initialValues.certificateFields : [emptyField()]
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [imageError, setImageError] = useState('');
  const [selectedFieldIndex, setSelectedFieldIndex] = useState(0);
  const [canvasWidth, setCanvasWidth] = useState(760);

  useEffect(() => {
    const frame = canvasFrameRef.current;
    if (!frame) {
      return undefined;
    }

    const updateWidth = () => {
      const styles = window.getComputedStyle(frame);
      const horizontalPadding =
        Number.parseFloat(styles.paddingLeft || '0') +
        Number.parseFloat(styles.paddingRight || '0');
      const availableWidth = frame.clientWidth - horizontalPadding;
      setCanvasWidth(Math.min(760, Math.max(280, availableWidth)));
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [step]);

  const previewScale = useMemo(() => {
    const width = Number(dimensions.width) || DEFAULT_WIDTH;
    return canvasWidth / width;
  }, [canvasWidth, dimensions.width]);

  const previewHeight = useMemo(() => {
    const height = Number(dimensions.height) || DEFAULT_HEIGHT;
    return height * previewScale;
  }, [dimensions.height, previewScale]);

  const updateField = (index, key, value) => {
    setCertificateFields((previous) =>
      previous.map((field, fieldIndex) =>
        fieldIndex === index ? { ...field, [key]: value } : field
      )
    );
  };

  const updateFontFamily = (family) => {
    setCertificateFields((previous) =>
      previous.map((field, index) =>
        index === selectedFieldIndex
          ? {
              ...field,
              fontFamily: family,
              fontStyle: NORMAL_ONLY_FONTS.includes(family) ? 'normal' : field.fontStyle
            }
          : field
      )
    );
  };

  const applyTypographyPreset = (preset) => {
    setCertificateFields((previous) =>
      previous.map((field, index) =>
        index === selectedFieldIndex ? { ...field, ...preset.style } : field
      )
    );
  };

  const moveField = (index, xPosition, yPosition) => {
    const maxX = Number(dimensions.width) || DEFAULT_WIDTH;
    const maxY = Number(dimensions.height) || DEFAULT_HEIGHT;
    setCertificateFields((previous) =>
      previous.map((field, fieldIndex) =>
        fieldIndex === index
          ? {
              ...field,
              xPosition: Math.round(clamp(xPosition, 0, maxX)),
              yPosition: Math.round(clamp(yPosition, 0, maxY))
            }
          : field
      )
    );
  };

  const handleBackgroundFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setImageError('');
    try {
      const image = await normalizeImageToPng(file);
      setBackgroundUrl(image.dataUrl);
      setDimensions({ width: image.width, height: image.height });
    } catch (error) {
      setImageError(error.message || 'Could not process the selected image');
    } finally {
      event.target.value = '';
    }
  };

  const addField = (fieldKey) => {
    const index = certificateFields.length;
    const nextField = { ...emptyField(index), fieldKey };
    setCertificateFields((previous) => [...previous, nextField]);
    setSelectedFieldIndex(index);
  };

  const removeField = (index) => {
    setCertificateFields((previous) => previous.filter((_, fieldIndex) => fieldIndex !== index));
    setSelectedFieldIndex((previous) => Math.max(0, Math.min(previous, certificateFields.length - 2)));
  };

  const handleCanvasPointerDown = (event) => {
    if (event.target !== event.currentTarget && event.target.dataset.canvasBackground !== 'true') {
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    moveField(
      selectedFieldIndex,
      (event.clientX - rect.left) / previewScale,
      (event.clientY - rect.top) / previewScale
    );
  };

  const handleFieldPointerDown = (event, index) => {
    event.preventDefault();
    event.stopPropagation();
    setSelectedFieldIndex(index);
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStateRef.current = {
      index,
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: certificateFields[index].xPosition,
      startY: certificateFields[index].yPosition
    };
  };

  const handleFieldPointerMove = (event) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    moveField(
      drag.index,
      drag.startX + (event.clientX - drag.startClientX) / previewScale,
      drag.startY + (event.clientY - drag.startClientY) / previewScale
    );
  };

  const stopDragging = (event) => {
    if (dragStateRef.current?.pointerId === event.pointerId) {
      dragStateRef.current = null;
    }
  };

  const handleFieldKeyDown = (event, index) => {
    const directions = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1]
    };
    const direction = directions[event.key];
    if (!direction) {
      return;
    }
    event.preventDefault();
    const distance = event.shiftKey ? 10 : 1;
    const field = certificateFields[index];
    moveField(
      index,
      field.xPosition + direction[0] * distance,
      field.yPosition + direction[1] * distance
    );
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setSubmitError('');

    try {
      await onSubmit({
        lmsId,
        name,
        backgroundUrl,
        dimensions: {
          width: Number(dimensions.width),
          height: Number(dimensions.height)
        },
        certificateFields
      });
    } catch (error) {
      setSubmitError(error.message || 'Could not save template');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedField = certificateFields[selectedFieldIndex];

  return (
    <form onSubmit={handleSubmit} className="min-w-0 space-y-6">
      <nav
        aria-label="Template setup progress"
        className="grid gap-3 sm:grid-cols-2"
      >
        {[1, 2].map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setStep(item)}
            className={`flex min-w-0 items-center gap-3 rounded-xl border px-4 py-3 text-left transition ${
              step === item
                ? 'border-brand-gold/60 bg-brand-gold/10 text-white'
                : 'border-brand-blue-lighter/70 bg-brand-blue/35 text-gray-400 hover:border-brand-gold/30'
            }`}
          >
            <span
              className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${
                step === item ? 'bg-brand-gold text-brand-blue' : 'bg-brand-blue-lighter text-gray-300'
              }`}
            >
              {item}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">
                {item === 1 ? 'Canvas setup' : 'Place fields'}
              </span>
              <span className="block text-xs opacity-70">
                {item === 1 ? 'Name and background' : 'Drag and style content'}
              </span>
            </span>
          </button>
        ))}
      </nav>

      {step === 1 ? (
        <section className="glass-panel overflow-hidden rounded-2xl">
          <div className="border-b border-brand-blue-lighter/60 p-6">
            <h2 className="font-display text-xl font-bold text-white">Start with your artwork</h2>
            <p className="mt-1 text-sm text-gray-400">
              Upload a finished blank certificate. We convert uploads to PDF-safe PNG automatically.
            </p>
          </div>

          <div className="grid items-start gap-6 p-4 sm:p-6 xl:grid-cols-[minmax(18rem,22rem)_minmax(0,1fr)]">
            <div className="space-y-5">
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Template name</label>
                <input
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className={inputClassName}
                  placeholder="Course completion certificate"
                />
              </div>

              <label className="group block cursor-pointer rounded-2xl border border-dashed border-brand-gold/40 bg-brand-gold/5 p-6 text-center transition hover:border-brand-gold/70 hover:bg-brand-gold/10">
                <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-brand-gold/15 text-xl text-brand-gold">
                  ↑
                </span>
                <span className="mt-3 block text-sm font-semibold text-white">
                  {backgroundUrl ? 'Replace background' : 'Upload certificate artwork'}
                </span>
                <span className="mt-1 block text-xs text-gray-400">
                  PNG, JPEG, WebP, GIF, or SVG
                </span>
                <input type="file" accept="image/*" onChange={handleBackgroundFile} className="sr-only" />
              </label>

              {imageError ? <p className="text-sm text-red-300">{imageError}</p> : null}

              <details className="rounded-xl border border-brand-blue-lighter/60 bg-brand-blue/30 p-4">
                <summary className="cursor-pointer text-sm font-medium text-gray-300">
                  Use an image URL instead
                </summary>
                <div className="mt-3">
                  <input
                    value={backgroundUrl.startsWith('data:') ? '' : backgroundUrl}
                    onChange={(event) => setBackgroundUrl(event.target.value)}
                    className={inputClassName}
                    placeholder="https://example.com/background.png"
                  />
                  <p className="mt-2 text-xs text-gray-500">
                    Use a public direct PNG or JPEG URL. Uploaded files are more reliable.
                  </p>
                </div>
              </details>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-gray-400">Width (px)</label>
                  <input
                    type="number"
                    min={100}
                    value={dimensions.width}
                    onChange={(event) =>
                      setDimensions((previous) => ({ ...previous, width: Number(event.target.value) }))
                    }
                    className={inputClassName}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-gray-400">Height (px)</label>
                  <input
                    type="number"
                    min={100}
                    value={dimensions.height}
                    onChange={(event) =>
                      setDimensions((previous) => ({ ...previous, height: Number(event.target.value) }))
                    }
                    className={inputClassName}
                  />
                </div>
              </div>
            </div>

            <div className="grid min-h-80 min-w-0 place-items-center overflow-hidden rounded-2xl border border-brand-blue-lighter/60 bg-brand-blue/25 p-4">
              {backgroundUrl ? (
                <img
                  src={getUploadUrl(backgroundUrl)}
                  alt="Certificate background preview"
                  className="max-h-[32rem] max-w-full rounded-lg bg-white object-contain shadow-2xl"
                />
              ) : (
                <div className="max-w-xs text-center">
                  <div className="mx-auto h-32 w-48 rounded-lg border border-dashed border-brand-blue-lighter bg-white/5" />
                  <p className="mt-4 text-sm text-gray-400">Your certificate preview will appear here.</p>
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end border-t border-brand-blue-lighter/60 p-5">
            <button
              type="button"
              disabled={!name || !backgroundUrl}
              onClick={() => setStep(2)}
              className="btn-primary px-5 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-50"
            >
              Design fields →
            </button>
          </div>
        </section>
      ) : (
        <section className="glass-panel overflow-hidden rounded-2xl">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-brand-blue-lighter/60 p-5">
            <div>
              <h2 className="font-display text-xl font-bold text-white">Design the dynamic content</h2>
              <p className="mt-1 text-sm text-gray-400">
                Drag fields directly. Use arrow keys for precision; hold Shift to move 10 px.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {FIELD_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => addField(key)}
                  className="rounded-lg border border-brand-blue-lighter bg-brand-blue/60 px-3 py-2 text-xs text-gray-200 transition hover:border-brand-gold/50 hover:text-brand-gold"
                >
                  + {key}
                </button>
              ))}
            </div>
          </div>

          <div className="grid min-h-[38rem] min-w-0 2xl:grid-cols-[minmax(0,1fr)_22rem]">
            <div
              ref={canvasFrameRef}
              className="min-w-0 overflow-hidden bg-brand-blue/20 p-4 sm:p-6"
            >
              <div className="mb-3 flex items-center justify-between text-xs text-gray-500">
                <span>{dimensions.width} × {dimensions.height} px</span>
                <span>{Math.round(previewScale * 100)}% preview</span>
              </div>
              {backgroundUrl ? (
                <div className="flex min-w-0 justify-center overflow-x-auto pb-2">
                  <div
                    role="presentation"
                    onPointerDown={handleCanvasPointerDown}
                    className="relative shrink-0 touch-none overflow-hidden rounded-lg border border-brand-blue-lighter bg-white shadow-2xl"
                    style={{ width: canvasWidth, height: previewHeight }}
                  >
                    <img
                      src={getUploadUrl(backgroundUrl)}
                      alt="Certificate background"
                      data-canvas-background="true"
                      className="pointer-events-auto absolute inset-0 h-full w-full select-none object-fill"
                      draggable={false}
                    />
                    {certificateFields.map((field, index) => {
                      const selected = selectedFieldIndex === index;
                      const qrField = field.fieldKey === 'QR Code';
                      const alignmentOffset =
                        field.alignment === 'center' ? '-50%' : field.alignment === 'right' ? '-100%' : '0';

                      return (
                        <button
                          key={`${field.fieldKey}-${index}`}
                          type="button"
                          aria-label={`Move ${field.fieldKey}`}
                          onPointerDown={(event) => handleFieldPointerDown(event, index)}
                          onPointerMove={handleFieldPointerMove}
                          onPointerUp={stopDragging}
                          onPointerCancel={stopDragging}
                          onKeyDown={(event) => handleFieldKeyDown(event, index)}
                          className={`absolute cursor-grab touch-none select-none whitespace-nowrap border px-1.5 py-0.5 text-left active:cursor-grabbing ${
                            selected
                              ? 'z-20 border-brand-gold bg-brand-gold/15 shadow-lg'
                              : 'z-10 border-transparent hover:border-brand-gold/50 hover:bg-brand-gold/10'
                          }`}
                          style={{
                            left: field.xPosition * previewScale,
                            top: field.yPosition * previewScale,
                            transform: `translateX(${alignmentOffset})`,
                            fontSize: qrField
                              ? Math.max(10, (field.fontSize || 96) * previewScale * 0.24)
                              : Math.max(9, (field.fontSize || 16) * previewScale),
                            width: qrField ? (field.fontSize || 96) * previewScale : 'auto',
                            height: qrField ? (field.fontSize || 96) * previewScale : 'auto',
                            color: field.fontColor || '#111827',
                            fontFamily: field.fontFamily || 'Inter',
                            fontWeight: field.fontWeight || 400,
                            fontStyle: field.fontStyle || 'normal',
                            letterSpacing: `${(field.letterSpacing || 0) * previewScale}px`,
                            textDecoration: field.underline ? 'underline' : 'none',
                            textAlign: field.alignment || 'left'
                          }}
                        >
                          {transformPreviewText(
                            FIELD_PREVIEWS[field.fieldKey] || field.fieldKey,
                            field.textTransform || 'none'
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-gray-500">Return to canvas setup and add a background.</p>
              )}
            </div>

            <aside className="min-w-0 border-t border-brand-blue-lighter/60 bg-brand-blue/35 p-5 2xl:max-h-[calc(100vh-8rem)] 2xl:overflow-y-auto 2xl:border-l 2xl:border-t-0">
              {selectedField ? (
                <div className="space-y-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-brand-gold">Selected field</p>
                      <h3 className="mt-1 font-semibold text-white">{selectedField.fieldKey}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeField(selectedFieldIndex)}
                      className="rounded-lg px-2 py-1 text-xs text-red-300 transition hover:bg-red-500/10"
                    >
                      Remove
                    </button>
                  </div>

                  <section>
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500">
                      Content
                    </p>
                    <label className="mb-1 block text-xs text-gray-400">Dynamic value</label>
                    <select
                      value={selectedField.fieldKey}
                      onChange={(event) => updateField(selectedFieldIndex, 'fieldKey', event.target.value)}
                      className={inputClassName}
                    >
                      {FIELD_KEYS.map((key) => (
                        <option key={key} value={key} className="bg-brand-blue">{key}</option>
                      ))}
                    </select>
                  </section>

                  <section className="border-t border-brand-blue-lighter/50 pt-5">
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500">
                      Position
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs text-gray-400">X position</label>
                        <input
                          type="number"
                          value={selectedField.xPosition}
                          onChange={(event) =>
                            moveField(selectedFieldIndex, Number(event.target.value), selectedField.yPosition)
                          }
                          className={inputClassName}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-gray-400">Y position</label>
                        <input
                          type="number"
                          value={selectedField.yPosition}
                          onChange={(event) =>
                            moveField(selectedFieldIndex, selectedField.xPosition, Number(event.target.value))
                          }
                          className={inputClassName}
                        />
                      </div>
                    </div>
                  </section>

                  <section className="border-t border-brand-blue-lighter/50 pt-5">
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500">
                      {selectedField.fieldKey === 'QR Code' ? 'Size' : 'Typography'}
                    </p>
                    <div>
                      <div className="mb-1 flex items-center justify-between gap-3">
                        <label className="block text-xs text-gray-400">
                          {selectedField.fieldKey === 'QR Code' ? 'QR size' : 'Font size'}
                        </label>
                        <input
                          type="number"
                          min={8}
                          max={selectedField.fieldKey === 'QR Code' ? 240 : 120}
                          value={selectedField.fontSize}
                          onChange={(event) =>
                            updateField(selectedFieldIndex, 'fontSize', Number(event.target.value))
                          }
                          className="w-20 rounded-md border border-brand-blue-lighter bg-brand-blue/60 px-2 py-1 text-right text-xs text-white outline-none focus:border-brand-gold/60"
                        />
                      </div>
                      <input
                        type="range"
                        min={8}
                        max={selectedField.fieldKey === 'QR Code' ? 240 : 120}
                        value={selectedField.fontSize}
                        onChange={(event) =>
                          updateField(selectedFieldIndex, 'fontSize', Number(event.target.value))
                        }
                        className="w-full accent-[#FFD700]"
                      />
                    </div>

                    {selectedField.fieldKey !== 'QR Code' ? (
                      <div className="mt-5 space-y-5">
                        <div>
                          <label className="mb-2 block text-xs text-gray-400">Quick styles</label>
                          <div className="grid grid-cols-2 gap-2">
                            {TYPOGRAPHY_PRESETS.map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => applyTypographyPreset(preset)}
                                className="rounded-lg border border-brand-blue-lighter/70 bg-brand-blue/45 p-2.5 text-left transition hover:border-brand-gold/50 hover:bg-brand-gold/5"
                              >
                                <span
                                  className="block truncate text-sm text-white"
                                  style={{ fontFamily: preset.style.fontFamily }}
                                >
                                  {preset.label}
                                </span>
                                <span className="mt-0.5 block text-[10px] text-gray-500">
                                  {preset.description}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="mb-1 block text-xs text-gray-400">Font family</label>
                          <select
                            value={selectedField.fontFamily}
                            onChange={(event) => updateFontFamily(event.target.value)}
                            className={inputClassName}
                          >
                            {FONT_GROUPS.map((group) => (
                              <optgroup key={group.label} label={group.label} className="bg-brand-blue">
                                {group.fonts.map((font) => (
                                  <option key={font} value={font}>{font}</option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-[1fr_3.5rem] gap-3">
                          <div>
                            <label className="mb-1 block text-xs text-gray-400">Weight</label>
                            <select
                              value={selectedField.fontWeight || 400}
                              onChange={(event) =>
                                updateField(selectedFieldIndex, 'fontWeight', Number(event.target.value))
                              }
                              disabled={selectedField.fontFamily === 'Great Vibes'}
                              className={`${inputClassName} disabled:cursor-not-allowed disabled:opacity-50`}
                            >
                              <option value={400} className="bg-brand-blue">Regular</option>
                              <option value={600} className="bg-brand-blue">Semi bold</option>
                              <option value={700} className="bg-brand-blue">Bold</option>
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-xs text-gray-400">Color</label>
                            <input
                              type="color"
                              value={selectedField.fontColor}
                              onChange={(event) =>
                                updateField(selectedFieldIndex, 'fontColor', event.target.value)
                              }
                              className="h-[42px] w-full cursor-pointer rounded-lg border border-brand-blue-lighter bg-brand-blue/60 p-1"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="mb-2 block text-xs text-gray-400">Emphasis</label>
                          <div className="grid grid-cols-3 gap-2">
                            <button
                              type="button"
                              disabled={NORMAL_ONLY_FONTS.includes(selectedField.fontFamily)}
                              onClick={() =>
                                updateField(
                                  selectedFieldIndex,
                                  'fontStyle',
                                  selectedField.fontStyle === 'italic' ? 'normal' : 'italic'
                                )
                              }
                              className={`rounded-lg border px-3 py-2 text-xs italic transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                selectedField.fontStyle === 'italic'
                                  ? 'bg-brand-gold text-brand-blue'
                                  : 'border-brand-blue-lighter bg-brand-blue/60 text-gray-300'
                              }`}
                            >
                              Italic
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateField(selectedFieldIndex, 'underline', !selectedField.underline)
                              }
                              className={`rounded-lg border px-3 py-2 text-xs underline transition ${
                                selectedField.underline
                                  ? 'bg-brand-gold text-brand-blue'
                                  : 'border-brand-blue-lighter bg-brand-blue/60 text-gray-300'
                              }`}
                            >
                              Underline
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateField(
                                  selectedFieldIndex,
                                  'fontWeight',
                                  (selectedField.fontWeight || 400) >= 700 ? 400 : 700
                                )
                              }
                              disabled={selectedField.fontFamily === 'Great Vibes'}
                              className={`rounded-lg border px-3 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                (selectedField.fontWeight || 400) >= 700
                                  ? 'bg-brand-gold text-brand-blue'
                                  : 'border-brand-blue-lighter bg-brand-blue/60 text-gray-300'
                              }`}
                            >
                              Bold
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="mb-1 block text-xs text-gray-400">Letter spacing</label>
                            <input
                              type="number"
                              min={-2}
                              max={12}
                              step={0.5}
                              value={selectedField.letterSpacing || 0}
                              onChange={(event) =>
                                updateField(selectedFieldIndex, 'letterSpacing', Number(event.target.value))
                              }
                              className={inputClassName}
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs text-gray-400">Letter case</label>
                            <select
                              value={selectedField.textTransform || 'none'}
                              onChange={(event) =>
                                updateField(selectedFieldIndex, 'textTransform', event.target.value)
                              }
                              className={inputClassName}
                            >
                              <option value="none" className="bg-brand-blue">As written</option>
                              <option value="uppercase" className="bg-brand-blue">UPPERCASE</option>
                              <option value="lowercase" className="bg-brand-blue">lowercase</option>
                              <option value="capitalize" className="bg-brand-blue">Title Case</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="mb-2 block text-xs text-gray-400">Anchor alignment</label>
                          <div className="grid grid-cols-3 overflow-hidden rounded-lg border border-brand-blue-lighter">
                            {['left', 'center', 'right'].map((alignment) => (
                              <button
                                key={alignment}
                                type="button"
                                onClick={() => updateField(selectedFieldIndex, 'alignment', alignment)}
                                className={`px-3 py-2 text-xs capitalize transition ${
                                  selectedField.alignment === alignment
                                    ? 'bg-brand-gold text-brand-blue'
                                    : 'bg-brand-blue/60 text-gray-300 hover:bg-brand-blue-lighter/60'
                                }`}
                              >
                                {alignment}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </section>

                  <div className="rounded-xl border border-brand-blue-lighter/60 bg-brand-blue/40 p-3 text-xs leading-5 text-gray-400">
                    Tip: center alignment makes the X position the visual center, which is easiest for names and course titles.
                  </div>
                </div>
              ) : (
                <div className="py-10 text-center text-sm text-gray-500">
                  Add a field above to begin.
                </div>
              )}
            </aside>
          </div>
        </section>
      )}

      {submitError ? (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {submitError}
        </p>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link href={cancelHref} className="btn-secondary px-6 py-2.5 text-center text-sm">Cancel</Link>
        <div className="flex flex-col-reverse gap-3 sm:flex-row">
          {step === 2 ? (
            <button type="button" onClick={() => setStep(1)} className="btn-secondary px-5 py-2.5 text-sm">
              ← Canvas setup
            </button>
          ) : null}
          <button
            type="submit"
            disabled={submitting || !name || !backgroundUrl}
            className="btn-primary px-6 py-2.5 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Saving…' : submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
}
