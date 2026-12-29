// Sends Hopomo's codes from the Google account that owns this script.
// Set up at script.google.com: paste this, add the script property EMAIL_KEY,
// then Deploy > New deployment > Web app, "Execute as: Me", "Who has access: Anyone".
// Nothing is sent without the key, so keep the key and the web app address private.
function doPost(e) {
  var reply = function (ok) {
    return ContentService.createTextOutput(JSON.stringify({ ok: ok })).setMimeType(ContentService.MimeType.JSON)
  }
  try {
    var data = JSON.parse(e.postData.contents)
    var key = PropertiesService.getScriptProperties().getProperty('EMAIL_KEY')
    if (!key || data.key !== key) return reply(false)
    MailApp.sendEmail({ to: data.to, subject: data.subject, body: data.text, htmlBody: data.html, name: 'Hopomo' })
    return reply(true)
  } catch (error) {
    return reply(false)
  }
}

// Run this once from the editor to allow the script to send email.
function allowSending() {
  MailApp.getRemainingDailyQuota()
}
