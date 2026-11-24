export const asyncHandler = (requestHandler) => {
    return (req, res, next) => {
        // If the promise resolves, great. If it rejects, pass it to the app.js global error handler.
        Promise.resolve(requestHandler(req, res, next)).catch((err) => next(err));
    };
};