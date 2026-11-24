export class ApiResponse {
    constructor(statusCode, data, message = "Success") {
        this.statusCode = statusCode;
        this.data = data;
        this.message = message;
        // Dynamically sets true if status is 2xx or 3xx, false if 4xx or 5xx
        this.success = statusCode < 400; 
    }
}