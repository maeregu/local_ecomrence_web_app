import { HttpError } from '../utils/http.js';

export function validate(schema, source = 'body') {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req[source]);
    if (!parsed.success) {
      return next(new HttpError(422, parsed.error.issues.map((issue) => issue.message).join(', ')));
    }
    req[source] = parsed.data;
    next();
  };
}
