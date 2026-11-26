export const validate = (schema) => (req, res, next) => {
  // Express 5: req.body is undefined when no body was sent
  const result = schema.safeParse(req.body ?? {});

  if (!result.success) {
    return res.status(400).json({
      error: 'Validation failed',
      details: result.error.issues.map((i) => ({
        field: i.path.join('.'),
        message: i.message,
      })),
    });
  }

  req.body = result.data;
  next();
};
