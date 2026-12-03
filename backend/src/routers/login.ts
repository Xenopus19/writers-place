import { Router } from "express";
import { LoginSchema } from "../schemas/loginSchema.js";
import { login } from "../services/login.js";

const loginRouter = Router();

loginRouter.post("/", async (req, res, next) => {
  try {
    const { username, password } = LoginSchema.parse(req.body);
    const loginResult = await login(username, password);
    res.json(loginResult);
  } catch (error) {
    next(error);
  }
});

export default loginRouter;