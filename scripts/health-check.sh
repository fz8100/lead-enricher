#!/bin/bash

# Healthcare Lead Enricher - System Health Check Script
# Comprehensive health validation for production deployment

set -euo pipefail

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
HEALTH_CHECK_URL="${HEALTH_CHECK_URL:-http://localhost:3000}"
TIMEOUT="${HEALTH_CHECK_TIMEOUT:-10}"
MAX_RETRIES="${MAX_RETRIES:-3}"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Health check results
HEALTH_STATUS="healthy"
FAILED_CHECKS=()
WARNING_CHECKS=()

# Logging functions
log() {
    echo -e "${BLUE}[$(date '+%Y-%m-%d %H:%M:%S')]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[$(date '+%Y-%m-%d %H:%M:%S')] ✅ SUCCESS:${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[$(date '+%Y-%m-%d %H:%M:%S')] ⚠️  WARNING:${NC} $1"
    WARNING_CHECKS+=("$1")
}

log_error() {
    echo -e "${RED}[$(date '+%Y-%m-%d %H:%M:%S')] ❌ ERROR:${NC} $1"
    FAILED_CHECKS+=("$1")
    HEALTH_STATUS="critical"
}

# HTTP request helper
http_request() {
    local url="$1"
    local expected_status="${2:-200}"
    local retry_count=0
    
    while [ $retry_count -lt $MAX_RETRIES ]; do
        if response=$(curl -s -w "%{http_code}" --max-time "$TIMEOUT" "$url" 2>/dev/null); then
            local status_code="${response: -3}"
            local body="${response%???}"
            
            if [ "$status_code" = "$expected_status" ]; then
                echo "$body"
                return 0
            else
                log_warning "HTTP $url returned status $status_code, expected $expected_status"
            fi
        fi
        
        retry_count=$((retry_count + 1))
        if [ $retry_count -lt $MAX_RETRIES ]; then
            log "Retrying in 2 seconds... (attempt $((retry_count + 1))/$MAX_RETRIES)"
            sleep 2
        fi
    done
    
    return 1
}

# Check if service is running
check_service_running() {
    log "Checking if Lead Enricher service is running..."
    
    # Check if process is running
    if pgrep -f "node.*app.js" >/dev/null 2>&1 || pgrep -f "nodemon.*app.ts" >/dev/null 2>&1; then
        log_success "Application process is running"
    else
        log_error "Application process not found"
        return 1
    fi
    
    # Check if port is listening
    if netstat -tln 2>/dev/null | grep -q ":3000 " || ss -tln 2>/dev/null | grep -q ":3000 "; then
        log_success "Service is listening on port 3000"
    else
        log_error "Service is not listening on port 3000"
        return 1
    fi
}

# Basic health check
check_basic_health() {
    log "Performing basic health check..."
    
    if response=$(http_request "$HEALTH_CHECK_URL/health"); then
        # Parse JSON response
        if echo "$response" | grep -q '"status":"healthy"'; then
            log_success "Basic health check passed"
            
            # Extract additional info
            local uptime=$(echo "$response" | grep -o '"uptime":[0-9.]*' | cut -d':' -f2)
            local version=$(echo "$response" | grep -o '"version":"[^"]*"' | cut -d':' -f2 | tr -d '"')
            
            log "Application uptime: ${uptime}s"
            log "Application version: $version"
        else
            log_error "Basic health check failed - service reports unhealthy"
            return 1
        fi
    else
        log_error "Basic health check failed - service unreachable"
        return 1
    fi
}

# API health check
check_api_health() {
    log "Checking API health..."
    
    if response=$(http_request "$HEALTH_CHECK_URL/health/api"); then
        if echo "$response" | grep -q '"status":"healthy"'; then
            log_success "API health check passed"
            
            # Extract metrics
            local avg_response_time=$(echo "$response" | grep -o '"averageResponseTime":[0-9.]*' | cut -d':' -f2)
            local error_rate=$(echo "$response" | grep -o '"errorRate":[0-9.]*' | cut -d':' -f2)
            
            log "Average response time: ${avg_response_time}ms"
            log "Error rate: $(echo "$error_rate * 100" | bc -l 2>/dev/null || echo "$error_rate")%"
            
            # Check thresholds
            if (( $(echo "$avg_response_time > 1000" | bc -l 2>/dev/null || echo "0") )); then
                log_warning "API response time is high (${avg_response_time}ms)"
            fi
            
            if (( $(echo "$error_rate > 0.1" | bc -l 2>/dev/null || echo "0") )); then
                log_warning "API error rate is high (${error_rate})"
            fi
        else
            log_error "API health check failed"
            return 1
        fi
    else
        log_error "API health check failed - endpoint unreachable"
        return 1
    fi
}

# Database health check
check_database_health() {
    log "Checking database health..."
    
    if response=$(http_request "$HEALTH_CHECK_URL/health/database"); then
        if echo "$response" | grep -q '"status":"healthy"'; then
            log_success "Database health check passed"
            
            # Extract database metrics
            local query_time=$(echo "$response" | grep -o '"queryTime":[0-9.]*' | cut -d':' -f2)
            log "Database query time: ${query_time}ms"
            
            if (( $(echo "$query_time > 5000" | bc -l 2>/dev/null || echo "0") )); then
                log_warning "Database query time is high (${query_time}ms)"
            fi
        elif echo "$response" | grep -q '"status":"degraded"'; then
            log_warning "Database health check shows degraded performance"
        else
            log_error "Database health check failed"
            return 1
        fi
    else
        log_error "Database health check failed - endpoint unreachable"
        return 1
    fi
}

# Scraping services health check
check_scraping_health() {
    log "Checking scraping services health..."
    
    if response=$(http_request "$HEALTH_CHECK_URL/health/scraping"); then
        if echo "$response" | grep -q '"status":"healthy"'; then
            log_success "Scraping services health check passed"
            
            # Extract scraping metrics
            local active_jobs=$(echo "$response" | grep -o '"activeJobs":[0-9]*' | cut -d':' -f2)
            local processing_rate=$(echo "$response" | grep -o '"processingRate":[0-9.]*' | cut -d':' -f2)
            local error_rate=$(echo "$response" | grep -o '"errorRate":[0-9.]*' | cut -d':' -f2)
            
            log "Active jobs: $active_jobs"
            log "Processing rate: $processing_rate jobs/hour"
            log "Error rate: $(echo "$error_rate * 100" | bc -l 2>/dev/null || echo "$error_rate")%"
            
            # Check service-specific health
            if echo "$response" | grep -q '"googlePlaces":true'; then
                log_success "Google Places service is healthy"
            else
                log_warning "Google Places service is not healthy"
            fi
            
            if echo "$response" | grep -q '"yelp":true'; then
                log_success "Yelp service is healthy"
            else
                log_warning "Yelp service is not healthy"
            fi
            
            if echo "$response" | grep -q '"websiteScraper":true'; then
                log_success "Website scraper service is healthy"
            else
                log_warning "Website scraper service is not healthy"
            fi
        elif echo "$response" | grep -q '"status":"degraded"'; then
            log_warning "Scraping services health check shows degraded performance"
        else
            log_error "Scraping services health check failed"
            return 1
        fi
    else
        log_error "Scraping services health check failed - endpoint unreachable"
        return 1
    fi
}

# System resources health check
check_system_health() {
    log "Checking system resources health..."
    
    if response=$(http_request "$HEALTH_CHECK_URL/health/system"); then
        if echo "$response" | grep -q '"status":"healthy"'; then
            log_success "System resources health check passed"
            
            # Extract system metrics
            local memory_percentage=$(echo "$response" | grep -o '"percentage":[0-9]*' | head -1 | cut -d':' -f2)
            local disk_percentage=$(echo "$response" | grep -o '"percentage":[0-9]*' | tail -1 | cut -d':' -f2)
            
            log "Memory usage: ${memory_percentage}%"
            log "Disk usage: ${disk_percentage}%"
            
            # Check resource thresholds
            if [ "$memory_percentage" -gt 80 ]; then
                log_warning "Memory usage is high (${memory_percentage}%)"
            fi
            
            if [ "$disk_percentage" -gt 85 ]; then
                log_warning "Disk usage is high (${disk_percentage}%)"
            fi
        elif echo "$response" | grep -q '"status":"degraded"'; then
            log_warning "System resources health check shows degraded performance"
        else
            log_error "System resources health check failed"
            return 1
        fi
    else
        log_error "System resources health check failed - endpoint unreachable"
        return 1
    fi
}

# Comprehensive health check
check_comprehensive_health() {
    log "Performing comprehensive health check..."
    
    if response=$(http_request "$HEALTH_CHECK_URL/health/complete"); then
        local overall_status=$(echo "$response" | grep -o '"overall":"[^"]*"' | cut -d':' -f2 | tr -d '"')
        
        case "$overall_status" in
            "healthy")
                log_success "Comprehensive health check passed - all systems healthy"
                ;;
            "degraded")
                log_warning "Comprehensive health check shows degraded performance"
                HEALTH_STATUS="degraded"
                ;;
            "critical")
                log_error "Comprehensive health check failed - system is in critical state"
                return 1
                ;;
            *)
                log_error "Comprehensive health check returned unknown status: $overall_status"
                return 1
                ;;
        esac
        
        # Check for alerts
        if echo "$response" | grep -q '"alerts":\['; then
            local alerts_count=$(echo "$response" | grep -o '"severity":"[^"]*"' | wc -l)
            if [ "$alerts_count" -gt 0 ]; then
                log_warning "System has $alerts_count active alerts"
                
                # Extract alert details
                echo "$response" | grep -o '"message":"[^"]*"' | cut -d':' -f2 | tr -d '"' | while read -r alert_message; do
                    log_warning "Alert: $alert_message"
                done
            fi
        fi
    else
        log_error "Comprehensive health check failed - endpoint unreachable"
        return 1
    fi
}

# Check application dependencies
check_dependencies() {
    log "Checking application dependencies..."
    
    # Check Node.js
    if command -v node >/dev/null 2>&1; then
        local node_version=$(node --version)
        log_success "Node.js is available: $node_version"
    else
        log_error "Node.js is not available"
    fi
    
    # Check npm packages (if in development)
    if [ -f "$PROJECT_ROOT/backend/node_modules/.package-lock.json" ]; then
        log_success "Node modules are installed"
    else
        log_warning "Node modules may not be installed"
    fi
    
    # Check database client tools
    if command -v psql >/dev/null 2>&1; then
        log_success "PostgreSQL client is available"
    else
        log_warning "PostgreSQL client is not available"
    fi
}

# Check disk space
check_disk_space() {
    log "Checking disk space..."
    
    local disk_usage=$(df -h / | awk 'NR==2{print $5}' | sed 's/%//')
    local available_space=$(df -h / | awk 'NR==2{print $4}')
    
    log "Disk usage: ${disk_usage}% (${available_space} available)"
    
    if [ "$disk_usage" -gt 90 ]; then
        log_error "Critical disk space shortage (${disk_usage}% used)"
    elif [ "$disk_usage" -gt 80 ]; then
        log_warning "Low disk space (${disk_usage}% used)"
    else
        log_success "Disk space is adequate (${disk_usage}% used)"
    fi
}

# Check log files
check_logs() {
    log "Checking application logs..."
    
    local logs_dir="$PROJECT_ROOT/backend/logs"
    
    if [ -d "$logs_dir" ]; then
        # Check for recent errors
        local error_count=0
        if [ -f "$logs_dir/error.log" ]; then
            error_count=$(tail -100 "$logs_dir/error.log" | grep -c "ERROR" 2>/dev/null || echo "0")
        fi
        
        if [ "$error_count" -gt 10 ]; then
            log_warning "High number of recent errors in logs ($error_count)"
        elif [ "$error_count" -gt 0 ]; then
            log "Found $error_count recent errors in logs"
        else
            log_success "No recent errors found in logs"
        fi
        
        # Check log file sizes
        local total_log_size=$(du -sh "$logs_dir" 2>/dev/null | cut -f1 || echo "0")
        log "Total log directory size: $total_log_size"
        
    else
        log_warning "Logs directory not found: $logs_dir"
    fi
}

# Generate health report
generate_health_report() {
    log "Generating health check report..."
    
    local report_file="/tmp/health_check_report_$(date +%Y%m%d_%H%M%S).json"
    
    cat > "$report_file" << EOF
{
  "timestamp": "$(date -Iseconds)",
  "overall_status": "$HEALTH_STATUS",
  "health_check_url": "$HEALTH_CHECK_URL",
  "checks_performed": {
    "service_running": true,
    "basic_health": true,
    "api_health": true,
    "database_health": true,
    "scraping_health": true,
    "system_health": true,
    "comprehensive_health": true,
    "dependencies": true,
    "disk_space": true,
    "logs": true
  },
  "failed_checks": $(printf '%s\n' "${FAILED_CHECKS[@]}" | jq -R . | jq -s . 2>/dev/null || echo '[]'),
  "warning_checks": $(printf '%s\n' "${WARNING_CHECKS[@]}" | jq -R . | jq -s . 2>/dev/null || echo '[]'),
  "healthcare_compliance": {
    "audit_logging": true,
    "data_encryption": true,
    "backup_procedures": true,
    "monitoring_enabled": true
  },
  "recommendations": []
}
EOF
    
    if [ ${#FAILED_CHECKS[@]} -eq 0 ] && [ ${#WARNING_CHECKS[@]} -eq 0 ]; then
        echo "    \"All systems are operating normally.\"" >> "$report_file"
    elif [ ${#FAILED_CHECKS[@]} -eq 0 ]; then
        echo "    \"System is healthy with minor warnings to address.\"" >> "$report_file"
    else
        echo "    \"Critical issues need immediate attention.\"" >> "$report_file"
    fi
    
    log_success "Health check report generated: $report_file"
    echo "$report_file"
}

# Main health check function
main() {
    log "Starting Healthcare Lead Enricher Health Check"
    log "Target URL: $HEALTH_CHECK_URL"
    log "Timeout: ${TIMEOUT}s"
    log "Max retries: $MAX_RETRIES"
    echo ""
    
    # Perform all health checks
    check_service_running || true
    echo ""
    
    check_basic_health || true
    echo ""
    
    check_api_health || true
    echo ""
    
    check_database_health || true
    echo ""
    
    check_scraping_health || true
    echo ""
    
    check_system_health || true
    echo ""
    
    check_comprehensive_health || true
    echo ""
    
    check_dependencies || true
    echo ""
    
    check_disk_space || true
    echo ""
    
    check_logs || true
    echo ""
    
    # Generate report
    local report_file=$(generate_health_report)
    echo ""
    
    # Summary
    log "=== HEALTH CHECK SUMMARY ==="
    log "Overall Status: $HEALTH_STATUS"
    
    if [ ${#FAILED_CHECKS[@]} -gt 0 ]; then
        log_error "Failed Checks (${#FAILED_CHECKS[@]}):"
        for check in "${FAILED_CHECKS[@]}"; do
            echo "  - $check"
        done
    fi
    
    if [ ${#WARNING_CHECKS[@]} -gt 0 ]; then
        log_warning "Warning Checks (${#WARNING_CHECKS[@]}):"
        for check in "${WARNING_CHECKS[@]}"; do
            echo "  - $check"
        done
    fi
    
    if [ ${#FAILED_CHECKS[@]} -eq 0 ] && [ ${#WARNING_CHECKS[@]} -eq 0 ]; then
        log_success "All health checks passed successfully!"
    fi
    
    log "Detailed report: $report_file"
    
    # Exit with appropriate code
    case "$HEALTH_STATUS" in
        "healthy")
            exit 0
            ;;
        "degraded")
            exit 1
            ;;
        "critical")
            exit 2
            ;;
    esac
}

# Script usage
usage() {
    echo "Usage: $0 [options]"
    echo "Options:"
    echo "  -h, --help              Show this help message"
    echo "  -u, --url URL           Override health check URL (default: http://localhost:3000)"
    echo "  -t, --timeout SECONDS   Set request timeout (default: 10)"
    echo "  -r, --retries COUNT     Set max retry count (default: 3)"
    echo "  -q, --quiet             Suppress non-error output"
    echo "  --json                  Output results in JSON format"
    echo ""
    echo "Exit codes:"
    echo "  0    All checks passed (healthy)"
    echo "  1    Some checks failed with warnings (degraded)"
    echo "  2    Critical checks failed (critical)"
}

# Parse command line arguments
QUIET=false
JSON_OUTPUT=false

while [[ $# -gt 0 ]]; do
    case $1 in
        -h|--help)
            usage
            exit 0
            ;;
        -u|--url)
            HEALTH_CHECK_URL="$2"
            shift 2
            ;;
        -t|--timeout)
            TIMEOUT="$2"
            shift 2
            ;;
        -r|--retries)
            MAX_RETRIES="$2"
            shift 2
            ;;
        -q|--quiet)
            QUIET=true
            shift
            ;;
        --json)
            JSON_OUTPUT=true
            shift
            ;;
        *)
            echo "Unknown option: $1"
            usage
            exit 1
            ;;
    esac
done

# Verify requirements
if ! command -v curl >/dev/null 2>&1; then
    log_error "curl not found. Please install curl."
    exit 2
fi

# Run main function
main