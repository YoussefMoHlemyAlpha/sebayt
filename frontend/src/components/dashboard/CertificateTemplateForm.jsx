'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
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

const emptyField = () => ({
  fieldKey: 'Student Name',
  xPosition: 100,
  yPosition: 100,
  fontSize: 24,
  fontColor: '#000000',
  fontFamily: 'Arial',
  alignment: 'left'
});

const PREVIEW_WIDTH = 640;

export default function CertificateTemplateForm({
  lmsId,
  initialValues,
  onSubmit,
  submitLabel,
  cancelHref
}) {
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [backgroundUrl, setBackgroundUrl] = useState('');
  const [dimensions, setDimensions] = useState({ width: 1200, height: 850 });
  const [certificateFields, setCertificateFields] = useState([emptyField()]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [selectedFieldIndex, setSelectedFieldIndex] = useState(0);

  useEffect(() => {
    if (!initialValues) {
      return;
    }

    setName(initialValues.name || '');
    setBackgroundUrl(initialValues.backgroundUrl || '');
    setDimensions({
      width: initialValues.dimensions?.width || 1200,
      height: initialValues.dimensions?.height || 850
    });
    setCertificateFields(
      initialValues.certificateFields?.length
        ? initialValues.certificateFields
        : [emptyField()]
    );
  }, [initialValues]);

  const previewScale = useMemo(() => {
    const width = Number(dimensions.width) || PREVIEW_WIDTH;
    return PREVIEW_WIDTH / width;
  }, [dimensions.width]);

  const previewHeight = useMemo(() => {
    const height = Number(dimensions.height) || 850;
    return height * previewScale;
  }, [dimensions.height, previewScale]);

  const handleBackgroundFile = (event) => {
    const file = event.target.files && event.target.files[0];

    if (!file) {
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      setBackgroundUrl(result);

      const image = new Image();

      image.onload = () => {
        setDimensions({
          width: image.naturalWidth || 1200,
          height: image.naturalHeight || 850
        });
      };

      image.src = result;
    };

    reader.readAsDataURL(file);
  };

  const updateField = (index, key, value) => {
    setCertificateFields((prev) =>
      prev.map((field, fieldIndex) =>
        fieldIndex === index ? { ...field, [key]: value } : field
      )
    );
  };

  const addField = () => {
    setCertificateFields((prev) => [...prev, emptyField()]);
    setSelectedFieldIndex(certificateFields.length);
  };

  const removeField = (index) => {
    setCertificateFields((prev) => {
      if (prev.length <= 1) {
        return prev;
      }

      return prev.filter((_, fieldIndex) => fieldIndex !== index);
    });
    setSelectedFieldIndex((prev) => (prev >= index && prev > 0 ? prev - 1 : prev));
  };

  const handlePreviewClick = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.round((event.clientX - rect.left) / previewScale);
    const y = Math.round((event.clientY - rect.top) / previewScale);

    updateField(selectedFieldIndex, 'xPosition', x);
    updateField(selectedFieldIndex, 'yPosition', y);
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

  const selectedField = certificateFields[selectedFieldIndex] || certificateFields[0];

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setStep(1)}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
            step === 1 ? 'bg-brand-gold text-brand-blue' : 'bg-brand-blue/50 text-gray-300'
          }`}
        >
          Step 1 · Background
        </button>
        <button
          type="button"
          onClick={() => setStep(2)}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
            step === 2 ? 'bg-brand-gold text-brand-blue' : 'bg-brand-blue/50 text-gray-300'
          }`}
        >
          Step 2 · Field mapping
        </button>
      </div>

      {step === 1 ? (
        <section className="glass-panel rounded-2xl p-6">
          <h2 className="font-display text-xl font-bold text-white">Template details</h2>
          <p className="mt-1 text-sm text-gray-400">Name your template and upload the blank certificate image.</p>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <label className="mb-1.5 block text-sm text-gray-300">Template name</label>
              <input
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                className={inputClassName}
                placeholder="Course completion certificate"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm text-gray-300">Background URL</label>
              <input
                required
                value={backgroundUrl}
                onChange={(event) => setBackgroundUrl(event.target.value)}
                className={inputClassName}
                placeholder="https://example.com/certificate-bg.png"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm text-gray-300">Upload background</label>
              <input
                type="file"
                accept="image/*"
                onChange={handleBackgroundFile}
                className="block w-full text-sm text-gray-400 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-gold file:px-4 file:py-2 file:text-sm file:font-medium file:text-brand-blue"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm text-gray-300">Width (px)</label>
              <input
                type="number"
                min={100}
                value={dimensions.width}
                onChange={(event) =>
                  setDimensions((prev) => ({ ...prev, width: Number(event.target.value) }))
                }
                className={inputClassName}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm text-gray-300">Height (px)</label>
              <input
                type="number"
                min={100}
                value={dimensions.height}
                onChange={(event) =>
                  setDimensions((prev) => ({ ...prev, height: Number(event.target.value) }))
                }
                className={inputClassName}
              />
            </div>

            {backgroundUrl ? (
              <div className="md:col-span-2">
                <img
                  src={getUploadUrl(backgroundUrl)}
                  alt="Background preview"
                  className="max-h-48 rounded-lg border border-brand-blue-lighter object-contain"
                />
              </div>
            ) : null}
          </div>

          <button type="button" onClick={() => setStep(2)} className="btn-secondary mt-6 px-5 py-2.5 text-sm">
            Continue to field mapping →
          </button>
        </section>
      ) : (
        <section className="glass-panel rounded-2xl p-6">
          <h2 className="font-display text-xl font-bold text-white">Field mapping</h2>
          <p className="mt-1 text-sm text-gray-400">
            Define where dynamic text appears. Click the preview to place the selected field, or edit coordinates manually.
          </p>

          <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_22rem]">
            <div>
              {backgroundUrl ? (
                <div
                  role="presentation"
                  onClick={handlePreviewClick}
                  className="relative cursor-crosshair overflow-hidden rounded-xl border border-brand-blue-lighter bg-white"
                  style={{ width: PREVIEW_WIDTH, height: previewHeight }}
                >
                  <img
                    src={getUploadUrl(backgroundUrl)}
                    alt="Certificate background"
                    className="absolute inset-0 h-full w-full object-fill"
                    draggable={false}
                  />
                  {certificateFields.map((field, index) => (
                    <span
                      key={`${field.fieldKey}-${index}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        setSelectedFieldIndex(index);
                      }}
                      className={`absolute whitespace-nowrap border px-1 ${
                        selectedFieldIndex === index
                          ? 'border-brand-gold bg-brand-gold/20'
                          : 'border-transparent'
                      }`}
                      style={{
                        left: field.xPosition * previewScale,
                        top: field.yPosition * previewScale,
                        fontSize: Math.max(10, (field.fontSize || 16) * previewScale),
                        color: field.fontColor || '#000000',
                        fontFamily: field.fontFamily || 'Arial',
                        textAlign: field.alignment || 'left'
                      }}
                    >
                      {field.fieldKey || 'Field'}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-500">Upload a background image in Step 1 first.</p>
              )}
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-gray-300">Fields</p>
                <button type="button" onClick={addField} className="text-xs text-brand-gold">
                  + Add field
                </button>
              </div>

              {certificateFields.map((field, index) => (
                <div
                  key={`field-editor-${index}`}
                  className={`rounded-xl border p-4 ${
                    selectedFieldIndex === index
                      ? 'border-brand-gold/50 bg-brand-gold/5'
                      : 'border-brand-blue-lighter/70 bg-brand-blue/35'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedFieldIndex(index)}
                    className="mb-3 text-left text-sm font-medium text-white"
                  >
                    Field {index + 1}
                  </button>

                  <div className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs text-gray-400">Field key</label>
                      <select
                        value={field.fieldKey}
                        onChange={(event) => updateField(index, 'fieldKey', event.target.value)}
                        className={inputClassName}
                      >
                        {FIELD_KEYS.map((key) => (
                          <option key={key} value={key} className="bg-brand-blue">
                            {key}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-xs text-gray-400">X</label>
                        <input
                          type="number"
                          value={field.xPosition}
                          onChange={(event) =>
                            updateField(index, 'xPosition', Number(event.target.value))
                          }
                          className={inputClassName}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-gray-400">Y</label>
                        <input
                          type="number"
                          value={field.yPosition}
                          onChange={(event) =>
                            updateField(index, 'yPosition', Number(event.target.value))
                          }
                          className={inputClassName}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-xs text-gray-400">Font size</label>
                        <input
                          type="number"
                          min={8}
                          value={field.fontSize}
                          onChange={(event) =>
                            updateField(index, 'fontSize', Number(event.target.value))
                          }
                          className={inputClassName}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-gray-400">Color</label>
                        <input
                          type="color"
                          value={field.fontColor}
                          onChange={(event) => updateField(index, 'fontColor', event.target.value)}
                          className="h-10 w-full cursor-pointer rounded-lg border border-brand-blue-lighter bg-brand-blue/60"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs text-gray-400">Font family</label>
                      <input
                        value={field.fontFamily}
                        onChange={(event) => updateField(index, 'fontFamily', event.target.value)}
                        className={inputClassName}
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs text-gray-400">Alignment</label>
                      <select
                        value={field.alignment}
                        onChange={(event) => updateField(index, 'alignment', event.target.value)}
                        className={inputClassName}
                      >
                        <option value="left" className="bg-brand-blue">Left</option>
                        <option value="center" className="bg-brand-blue">Center</option>
                        <option value="right" className="bg-brand-blue">Right</option>
                      </select>
                    </div>

                    {certificateFields.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => removeField(index)}
                        className="text-xs text-red-300"
                      >
                        Remove field
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}

              {selectedField ? (
                <p className="text-xs text-gray-500">
                  Selected: {selectedField.fieldKey} at ({selectedField.xPosition}, {selectedField.yPosition})
                </p>
              ) : null}
            </div>
          </div>
        </section>
      )}

      {submitError ? (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {submitError}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={submitting} className="btn-primary px-6 py-2.5 disabled:opacity-60">
          {submitting ? 'Saving…' : submitLabel}
        </button>
        <Link href={cancelHref} className="btn-secondary px-6 py-2.5 text-sm">
          Cancel
        </Link>
      </div>
    </form>
  );
}
