import { Router } from "express";
import { atualizarServico, cadastrarServico, excluirServico, listarServicos } from "../controllers/servicoController";

const router = Router();

router.get("/", listarServicos);
router.post("/", cadastrarServico);
router.put("/:id_recurso", atualizarServico);
router.delete("/:id_recurso", excluirServico);

export default router;
