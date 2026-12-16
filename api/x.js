
var SUPABASE_URL = "https://aiwehdjwrtngjfibodcl.supabase.co";
var BUCKET = "shared-letter-images";
var SITE = "https://polenca-letters.vercel.app";
var ID_RE = /^[A-Za-z0-9_-]{16,64}$/;

function send(res, status, html, cache) {
  res.statusCode = status;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", cache);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.end(html);
}

module.exports = async function handler(req, res) {
  var id = "";
  try {
    id = (req.query && req.query.id) ||
      new URL(req.url, SITE).searchParams.get("id") || "";
  } catch (e) { id = ""; }
  if (Array.isArray(id)) id = id[0] || "";

  if (!ID_RE.test(id)) {
    send(res, 404,
      "<!doctype html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\">" +
      "<meta name=\"robots\" content=\"noindex\">" +
      "<title>Polenca Letters</title></head><body>" +
      "<p>Cartinha não encontrada. <a href=\"" + SITE + "\">Fazer a minha</a></p>" +
      "</body></html>",
      "no-store");
    return;
  }

  var img = SUPABASE_URL + "/storage/v1/object/public/" + BUCKET + "/" + id + ".png";
  // sem imagem no bucket, sem card
  try {
    var head = await fetch(img, { method: "HEAD", signal: AbortSignal.timeout(5000) });
    if (!head.ok) throw new Error("not found");
  } catch (e) {
    send(res, 404,
      "<!doctype html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\">" +
      "<meta name=\"robots\" content=\"noindex\">" +
      "<title>Polenca Letters</title></head><body>" +
      "<p>Cartinha não encontrada. <a href=\"" + SITE + "\">Fazer a minha</a></p>" +
      "</body></html>",
      "no-store");
    return;
  }
  var page = SITE + "/x/" + id;
  var title = "Uma cartinha do Polenca Letters";
  var desc = "Fiz uma cartinha no Polenca Letters. Faz a sua também!";

  send(res, 200,
    "<!doctype html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\">" +
    "<title>" + title + "</title>" +
    "<meta name=\"description\" content=\"" + desc + "\">" +
    "<link rel=\"canonical\" href=\"" + page + "\">" +
    "<meta property=\"og:type\" content=\"website\">" +
    "<meta property=\"og:site_name\" content=\"Polenca Letters\">" +
    "<meta property=\"og:title\" content=\"" + title + "\">" +
    "<meta property=\"og:description\" content=\"" + desc + "\">" +
    "<meta property=\"og:image\" content=\"" + img + "\">" +
    "<meta property=\"og:image:type\" content=\"image/png\">" +
    "<meta property=\"og:image:width\" content=\"1200\">" +
    "<meta property=\"og:image:height\" content=\"1560\">" +
    "<meta property=\"og:url\" content=\"" + page + "\">" +
    "<meta name=\"twitter:card\" content=\"summary_large_image\">" +
    "<meta name=\"twitter:title\" content=\"" + title + "\">" +
    "<meta name=\"twitter:description\" content=\"" + desc + "\">" +
    "<meta name=\"twitter:image\" content=\"" + img + "\">" +
    "<meta http-equiv=\"refresh\" content=\"0;url=" + SITE + "\">" +
    "</head><body>" +
    "<p><a href=\"" + SITE + "\">Polenca Letters</a></p>" +
    "</body></html>",
    "public, max-age=3600, s-maxage=3600");
};
