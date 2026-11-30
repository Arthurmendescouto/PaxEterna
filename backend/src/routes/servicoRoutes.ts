import { Router } from "express";
import { atualizarServico, cadastrarServico, listarServicos } from "../controllers/servicoController";

const router = Router();

router.get("/", listarServicos);
router.post("/", cadastrarServico);
router.put("/:id_recurso", atualizarServico);

export default router;
