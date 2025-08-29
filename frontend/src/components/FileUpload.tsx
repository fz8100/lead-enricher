import { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { Upload, FileText, CheckCircle, AlertCircle, X } from 'lucide-react';
import { jobsApi } from '@/lib/api';
import type { JobCreateResponse } from '@/types/job.types';

// ========================================
// INTERFACES
// ========================================
interface FileUploadProps {
  onJobCreated: (jobId: number) => void;
}

interface UploadState {
  isUploading: boolean;
  uploadProgress: number;
  error: string | null;
  success: boolean;
}

interface ValidationError {
  message: string;
  severity: 'error' | 'warning';
}

// ========================================
// FILE UPLOAD COMPONENT
// ========================================
export default function FileUpload({ onJobCreated }: FileUploadProps): JSX.Element {
  const [uploadState, setUploadState] = useState<UploadState>({
    isUploading: false,
    uploadProgress: 0,
    error: null,
    success: false,
  });

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [validationErrors, setValidationErrors] = useState<ValidationError[]>([]);

  // File validation
  const validateFile = useCallback((file: File): ValidationError[] => {
    const errors: ValidationError[] = [];

    // Check file type
    if (!file.name.toLowerCase().endsWith('.csv')) {
      errors.push({
        message: 'Please upload a CSV file (.csv extension required)',
        severity: 'error',
      });
    }

    // Check file size (10MB limit)
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      errors.push({
        message: 'File size must be less than 10MB',
        severity: 'error',
      });
    }

    // Check if file is empty
    if (file.size === 0) {
      errors.push({
        message: 'File appears to be empty',
        severity: 'error',
      });
    }

    // Warning for large files
    const warningSize = 5 * 1024 * 1024; // 5MB
    if (file.size > warningSize && file.size <= maxSize) {
      errors.push({
        message: 'Large file detected. Processing may take longer.',
        severity: 'warning',
      });
    }

    return errors;
  }, []);

  // Handle file drop
  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      setUploadState({ isUploading: false, uploadProgress: 0, error: null, success: false });
      
      if (acceptedFiles.length === 0) {
        setUploadState(prev => ({ 
          ...prev, 
          error: 'No valid files selected. Please select a CSV file.' 
        }));
        return;
      }

      const file = acceptedFiles[0];
      if (file) {
        const errors = validateFile(file);
        setValidationErrors(errors);

        // Only set file if no critical errors
        const hasErrors = errors.some(error => error.severity === 'error');
        if (!hasErrors) {
          setSelectedFile(file);
        }
      }
    },
    [validateFile]
  );

  // Handle file rejection
  const onDropRejected = useCallback(() => {
    setUploadState(prev => ({
      ...prev,
      error: 'File rejected. Please ensure you are uploading a valid CSV file.'
    }));
    setValidationErrors([]);
    setSelectedFile(null);
  }, []);

  // Configure dropzone
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    onDropRejected,
    accept: {
      'text/csv': ['.csv'],
      'application/vnd.ms-excel': ['.csv'],
    },
    multiple: false,
    maxSize: 10 * 1024 * 1024, // 10MB
  });

  // Handle upload
  const handleUpload = async (): Promise<void> => {
    if (!selectedFile) {
      setUploadState(prev => ({ 
        ...prev, 
        error: 'No file selected for upload' 
      }));
      return;
    }

    setUploadState({
      isUploading: true,
      uploadProgress: 0,
      error: null,
      success: false,
    });

    try {
      // Simulate upload progress
      const progressInterval = setInterval(() => {
        setUploadState(prev => ({
          ...prev,
          uploadProgress: Math.min(prev.uploadProgress + Math.random() * 20, 90),
        }));
      }, 500);

      const response = await jobsApi.createJob(selectedFile);

      clearInterval(progressInterval);
      
      // Type guard to check if response is a valid JobCreateResponse
      if (response && typeof response === 'object' && 'success' in response) {
        const jobResponse = response as JobCreateResponse;
        
        if (jobResponse.success && jobResponse.jobId) {
          setUploadState({
            isUploading: false,
            uploadProgress: 100,
            error: null,
            success: true,
          });
          
          // Log Apify integration details if available
          if (jobResponse.apifyRunId) {
            // Job created with Apify integration - logging removed for production
          }
          onJobCreated(jobResponse.jobId);
        } else {
          throw new Error(jobResponse.error ?? 'Job creation failed');
        }
      } else {
        throw new Error('Invalid response from server');
      }

    } catch (error) {
      let errorMessage = 'Upload failed';
      
      if (error instanceof Error) {
        errorMessage = error.message;
        
        // Handle network errors specifically
        if (error.message.includes('fetch') || error.message.includes('Network')) {
          errorMessage = 'Backend server is not available. Please ensure the backend is running on the correct port.';
        } else if (error.message.includes('ECONNREFUSED')) {
          errorMessage = 'Connection refused - Backend server may not be running.';
        }
      }
      
      setUploadState({
        isUploading: false,
        uploadProgress: 0,
        error: errorMessage,
        success: false,
      });
    }
  };

  // Clear selection
  const clearSelection = (): void => {
    setSelectedFile(null);
    setValidationErrors([]);
    setUploadState({ isUploading: false, uploadProgress: 0, error: null, success: false });
  };

  // Format file size
  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="w-full max-w-3xl mx-auto">
      {/* Drop Zone */}
      <div
        {...getRootProps()}
        className={`
          relative border-2 border-dashed rounded-lg p-8 text-center transition-all duration-200 cursor-pointer
          ${isDragActive 
            ? 'border-blue-500 bg-blue-50' 
            : selectedFile
            ? 'border-green-400 bg-green-50'
            : validationErrors.some(e => e.severity === 'error')
            ? 'border-red-400 bg-red-50'
            : 'border-gray-300 bg-gray-50 hover:border-gray-400 hover:bg-gray-100'
          }
          ${uploadState.isUploading ? 'pointer-events-none opacity-75' : ''}
        `}
      >
        <input {...getInputProps()} />
        
        <div className="flex flex-col items-center space-y-4">
          <div className={`p-4 rounded-full ${
            selectedFile && validationErrors.every(e => e.severity !== 'error')
              ? 'bg-green-100 text-green-600'
              : validationErrors.some(e => e.severity === 'error')
              ? 'bg-red-100 text-red-600'
              : isDragActive
              ? 'bg-blue-100 text-blue-600'
              : 'bg-gray-100 text-gray-600'
          }`}>
            {selectedFile && validationErrors.every(e => e.severity !== 'error') ? (
              <CheckCircle className="h-8 w-8" />
            ) : validationErrors.some(e => e.severity === 'error') ? (
              <AlertCircle className="h-8 w-8" />
            ) : (
              <Upload className="h-8 w-8" />
            )}
          </div>

          <div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              {isDragActive
                ? 'Drop your CSV file here'
                : selectedFile
                ? 'File Selected'
                : 'Upload Apollo.io CSV File'
              }
            </h3>
            <p className="text-sm text-gray-600">
              {selectedFile
                ? `${selectedFile.name} (${formatFileSize(selectedFile.size)})`
                : 'Drag & drop your CSV file here, or click to browse'
              }
            </p>
            <p className="text-xs text-gray-500 mt-2">
              Supported format: .csv (max 10MB)
            </p>
          </div>
        </div>
      </div>

      {/* Validation Errors/Warnings */}
      {validationErrors.length > 0 && (
        <div className="mt-4 space-y-2">
          {validationErrors.map((error, index) => (
            <div
              key={`validation-error-${index}`}
              className={`flex items-center space-x-2 p-3 rounded-md text-sm ${
                error.severity === 'error'
                  ? 'bg-red-50 text-red-700 border border-red-200'
                  : 'bg-yellow-50 text-yellow-700 border border-yellow-200'
              }`}
            >
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              <span>{error.message}</span>
            </div>
          ))}
        </div>
      )}

      {/* Upload Progress */}
      {uploadState.isUploading && (
        <div className="mt-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-700">Uploading...</span>
            <span className="text-sm text-gray-600">{Math.round(uploadState.uploadProgress)}%</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-blue-600 h-2 rounded-full transition-all duration-300"
              style={{ width: `${uploadState.uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Error Message */}
      {uploadState.error && (
        <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-md">
          <div className="flex items-center space-x-2">
            <AlertCircle className="h-4 w-4 text-red-600" />
            <span className="text-sm text-red-700">{uploadState.error}</span>
          </div>
        </div>
      )}

      {/* Success Message */}
      {uploadState.success && (
        <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded-md">
          <div className="flex items-center space-x-2">
            <CheckCircle className="h-4 w-4 text-green-600" />
            <span className="text-sm text-green-700">
              File uploaded successfully! Redirecting to job monitoring...
            </span>
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="mt-6 flex space-x-4">
        {selectedFile && !uploadState.isUploading && !uploadState.success && (
          <>
            <button
              onClick={() => void handleUpload()}
              disabled={
                uploadState.isUploading || 
                validationErrors.some(error => error.severity === 'error')
              }
              className="flex-1 bg-blue-600 text-white px-6 py-3 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-200"
            >
              {uploadState.isUploading ? 'Uploading...' : 'Start Processing'}
            </button>
            <button
              onClick={clearSelection}
              disabled={uploadState.isUploading}
              className="px-4 py-3 text-gray-600 hover:text-gray-800 border border-gray-300 rounded-lg hover:border-gray-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-200"
            >
              <X className="h-4 w-4" />
            </button>
          </>
        )}
      </div>

      {/* File Requirements */}
      <div className="mt-8 p-4 bg-blue-50 border border-blue-200 rounded-lg">
        <div className="flex items-start space-x-3">
          <FileText className="h-5 w-5 text-blue-600 mt-0.5" />
          <div>
            <h4 className="text-sm font-semibold text-blue-900 mb-2">
              CSV File Requirements
            </h4>
            <ul className="text-xs text-blue-700 space-y-1">
              <li>• Apollo.io export format with organization details</li>
              <li>• Required columns: Organization Name, Phone, Address, City, State</li>
              <li>• Healthcare industry leads preferred</li>
              <li>• Maximum file size: 10MB</li>
              <li>• UTF-8 encoding recommended</li>
              <li>• Processing powered by Apify actors for reliable data scraping</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}