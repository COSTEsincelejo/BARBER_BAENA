const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/barberosController");

router.get("/", ctrl.listarPublico);

module.exports = router;
