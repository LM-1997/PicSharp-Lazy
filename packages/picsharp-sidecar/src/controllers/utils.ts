import { Context } from 'hono';
import { Hook } from '@hono/zod-validator';
import { z } from 'zod';

const normalizedAxis = z.number().min(0).max(1);
export const resizeCropPosition = z.tuple([normalizedAxis, normalizedAxis]).optional();

export const payloadValidator: Hook<any, any, any, any> = (result, c: Context) => {
  if (!result.success) {
    return c.json(
      {
        code: -1,
        err_msg: `Parameter verification failed`,
        errors: JSON.stringify(result.error.issues),
        status: 400,
      },
      400,
    );
  }
};
