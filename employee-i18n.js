/* Fixed employee UI wording. Free-text notes, customer names and instructions are intentionally unchanged. */
(function(root){
'use strict';
const dictionary={
 'Schließen':['Close','سد'],'Abbrechen':['Cancel','إلغاء'],'Speichern':['Save','سجل'],'Status':['Status','الحالة'],'Notizen':['Notes','ملاحظات'],'Foto':['Photo','تصويرة'],'Fotos (max. 4)':['Photos (max. 4)','تصاور (حتى لـ 4)'],'Foto entfernen':['Remove photo','حيد التصويرة'],'Foto konnte nicht gelesen werden.':['Could not read the photo.','التصويرة ما تقراتش.'],'Keine Bearbeitungsfreigabe.':['No editing permission.','ما عندكش صلاحية التعديل.'],'Auftrag dokumentieren':['Document job','سجل الخدمة'],'Schaden melden':['Report damage','بلغ على الضرر'],'Schaden / Beschreibung':['Damage / description','الضرر / الوصف'],'Schadensmeldung gespeichert.':['Damage report saved.','تسجل البلاغ على الضرر.'],'Auftrag dokumentiert.':['Job documented.','تسجلات الخدمة.'],'Bitte ein freigegebenes Objekt und einen Titel wählen.':['Choose an assigned property and enter a title.','اختار مكان عندك فيه الصلاحية وكتب عنوان.'],
 'Ablesung':['Reading','قراءة العداد'],'Vorheriger dokumentierter Stand':['Previous recorded reading','القراءة السابقة المسجلة'],'Zählerstand':['Meter reading','قراءة العداد'],'Ablesedatum (optional)':['Reading date (optional)','تاريخ القراءة (اختياري)'],'Zählernummer (bei Wechsel ändern)':['Meter number (change if replaced)','رقم العداد (بدلو إلا تبدل العداد)'],'Bemerkungen / Zählerwechsel':['Notes / meter replacement','ملاحظات / تبديل العداد'],'Zählerfotos (bis zu 4)':['Meter photos (up to 4)','تصاور العداد (حتى لـ 4)'],'Kamera öffnen':['Open camera','حل الكاميرا'],'Fotos auswählen':['Choose photos','اختار التصاور'],'Entfernen':['Remove','حيد'],'Zählerfoto':['Meter photo','تصويرة العداد'],'Zählerwechsel – kein Verbrauch über den Wechsel berechnet.':['Meter replaced — consumption across the replacement is not calculated.','تبدل العداد — الاستهلاك بين العدادين ما تحسبش.'],'Achtung: Stand ist niedriger als zuvor. Zählernummer oder Eingabe prüfen.':['Reading is lower than before. Check the meter number or value.','القراءة أقل من قبل. راجع رقم العداد ولا القيمة.'],'Maximal 4 Fotos pro Ablesung.':['Maximum 4 photos per reading.','حتى لـ 4 تصاور لكل قراءة.'],'Der Stand ist niedriger als zuvor. Trotzdem speichern?':['Reading is lower than before. Save anyway?','القراءة أقل من قبل. تسجلها واخا هكا؟'],'Ablesung gespeichert.':['Reading saved.','تسجلات القراءة.'],'Monat erfassen':['Record month','سجل الشهر'],'Ablesedatum für neue Werte (optional)':['Date for new readings (optional)','تاريخ القراءات الجديدة (اختياري)'],'Leere Felder bleiben unverändert. Zählerwechsel und Fotos über die einzelne Ablesung erfassen.':['Blank fields stay unchanged. Record meter replacements and photos individually.','الخانات الخاوية تبقى كيف ما هي. سجل تبديل العداد والتصاور فكل قراءة بوحدها.'],'Vormonat':['Previous month','الشهر اللي فات'],'Ablesungen speichern':['Save readings','سجل القراءات'],'Keine Änderungen.':['No changes.','ما كاين حتى تغيير.'],'Ablesungen gespeichert.':['readings saved.','قراءات تسجلو.'],'Bitte höchstens 100 Ablesungen gleichzeitig speichern.':['Save up to 100 readings at a time.','سجل حتى لـ 100 قراءة فالمرة.'],'Niedriger Stand bei':['Lower reading for','قراءة ناقصة عند'],'Bitte einzeln prüfen oder Zählerwechsel erfassen.':['Check individually or record meter replacement.','راجع كل واحد ولا سجل تبديل العداد.'],
 'Zählerstände':['Meter readings','قراءات العدادات'],'Ablesemonat':['Reading month','شهر القراءة'],'Keine Zähler':['No meters','ما كايناش عدادات'],'Noch nicht abgelesen':['Not recorded yet','باقي ما تقراش'],'Zähler / Standort':['Meter / location','العداد / المكان'],'Verbrauch':['Consumption','الاستهلاك'],'Erfasst':['Recorded','تسجل'],'Zählerwechsel':['Meter replaced','تبدل العداد'],'Zählerzuordnung prüfen':['Check meter identity','راجع العداد'],'Stand kleiner als Vormonat':['Reading lower than previous month','القراءة أقل من الشهر اللي فات'],'Mehr als doppelt so hoher Verbrauch wie im Vormonat':['More than twice last month’s consumption','الاستهلاك كثر من جوج مرات الشهر اللي فات'],'Mehrere Ablesungen prüfen':['Check multiple readings','راجع القراءات المكررة'],'Zählernummer':['Meter number','رقم العداد'],'Jahresübersicht':['Year overview','نظرة على العام'],'Fotos':['Photos','تصاور'],'Kein Foto':['No photo','ما كايناش تصويرة'],'Zählerstand erfassen':['Record reading','سجل القراءة'],'Zählerstand bearbeiten':['Edit reading','بدل القراءة'],'Objekt':['Property','المكان'],'Standort':['Location','الموقع'],'Strom':['Electricity','الضو'],'Wasser':['Water','الما'],'Gas':['Gas','الغاز'],'Wärme':['Heat','السخونية'],'Sonstiges':['Other','حاجة أخرى'],
 'Reinigungsmittel':['Cleaning products','مواد التنظيف'],'Besen':['Broom','مكنسة'],'Müllschippe':['Dustpan','مجراف الزبل'],'Mülltüten 120 l':['Bin bags 120 L','ميكات الزبل 120 لتر'],'Mülltüten 60 l':['Bin bags 60 L','ميكات الزبل 60 لتر'],'Batterien':['Batteries','بطاريات'],'Akku':['Rechargeable battery','بطارية كتشارجا'],'Rasenmäher':['Lawn mower','ماكينة قطع العشب'],'Max. 4 Fotos':['Max. 4 photos','حتى لـ 4 تصاور'],'Synchronisierung läuft …':['Syncing …','كنزامنو …'],'Mit der Cloud synchronisiert.':['Synced with cloud.','تزامن مع السحابة.'],'Keine Internetverbindung.':['No internet connection.','ما كاينش الإنترنت.'],'Gespeichert':['Saved','تسجل'],'Checkliste':['Checklist','لائحة الخدمة'],'Auftrag':['Job','الخدمة'],'Objekte':['Properties','الأماكن'],'Abmelden':['Sign out','خرج']
};
Object.assign(dictionary,{
 'Vorgesehenes Absenderkonto':['Intended sender account','حساب الإرسال المقصود'],
 'Firmen-E-Mail nicht hinterlegt':['Company email not configured','الإيميل ديال الشركة ما مسجلش'],
 'Im E-Mail-Programm unter „Von“ das Firmenkonto auswählen. Die App kann den Absender nicht automatisch festlegen.':['Choose the company account in the From field of your mail app. This app cannot select the sender automatically.','اختار حساب الشركة فخانة المرسل فبرنامج الإيميل. التطبيق ما يقدرش يعين المرسل بوحدو.'],
 'Zählerstände werden mit der Verwaltung synchronisiert. Für externe Nachrichten bitte „Melden“ verwenden.':['Meter readings sync with management. Use Report for any external issues.','قراءات العدادات كيتزامنو مع الإدارة. استعمل التبليغ لأي موضوع خارجي.'],
 'Verwaltungskontakt nicht hinterlegt':['Management contact not configured','الإيميل ديال الإدارة ما مسجلش'],
 'Technik / Schadensmeldung':['Technical issue / damage report','مشكل تقني / بلاغ ضرر'],
 'Bitte ein einzelnes Objekt für den E-Mail-Versand auswählen.':['Choose one property for email.','اختار غير عقار واحد للإيميل.'],
 'PDF teilen (ohne Empfänger)':['Share PDF (without recipient)','شارك PDF بلا عنوان المستلم'],
 '1. PDF speichern · 2. E-Mail öffnen':['1. Save PDF · 2. Open email','1. حفظ PDF · 2. حل الإيميل'],
 'Optional: PDF über das Teilen-Menü anhängen. Der Empfänger wird dort nicht übernommen.':['Optional: attach the PDF via sharing. The recipient is not transferred.','اختياري: شارك PDF كمرفق. عنوان المستلم ما كيتنقلش.']
});
Object.assign(dictionary,{
 'PDF / E-Mail':['PDF / Email','PDF / الإيميل'],
 'Zählerprotokoll erstellen':['Create meter report','وجد تقرير العدادات'],
 'Objekt auswählen':['Choose property','اختار المكان'],
 'Berichtsmonat':['Report month','شهر التقرير'],
 'Tabellenumfang':['Report range','مدة التقرير'],
 'Monat mit Vormonat':['Month and previous month','الشهر والشهر اللي فات'],
 'E-Mail-Empfänger (optional)':['Email recipient (optional)','الإيميل ديال اللي غادي يتوصل (اختياري)'],
 'Alle Zähler des gewählten Objekts, mit Tabelle und Fotos des Berichtsmonats.':['All meters for the selected property, with table and photos for the report month.','جميع العدادات ديال هاد العقار مع الجدول وتصاور شهر التقرير.'],
 'Zähler':['Meters','العدادات'],
 'Zählerprotokoll (PDF)':['Meter report (PDF)','تقرير العدادات (PDF)'],
 'Zählerprotokoll per E-Mail':['Meter report by email','تقرير العدادات بالإيميل'],
 'PDF per E-Mail vorbereiten':['Prepare PDF for email','وجد PDF للإيميل'],
 'PDF per E-Mail teilen':['Share PDF by email','شارك PDF بالإيميل'],
 'Logo erneut kopieren':['Copy logo again','عاود نسخ اللوغو'],
 'Bitte Firmenlogo vor dem E-Mail-Versand kopieren.':['Please copy the company logo before sending the email.','نسخ لوغو الشركة قبل ما تصيفط الإيميل.'],
 'Wähle im Teilen-Menü Mail. Die PDF wird als Datei übergeben. Empfänger in Mail eintragen, Text prüfen und Logo einsetzen.':['Choose Mail in the share menu. The PDF is passed as a file. Enter the recipient in Mail, check the text and paste the logo.','اختار Mail فالقائمة ديال المشاركة. PDF غادي يتزاد كملف. دخل المستلم وراجع النص ولصق اللوغو.'],
 'PDF manuell anhängen':['Attach PDF manually','زيد PDF بيدك'],
 'PDF herunterladen, E-Mail öffnen und die Datei aus Downloads anhängen.':['Download the PDF, open email and attach the file from Downloads.','حمّل PDF وحل الإيميل وزيد الملف من التنزيلات.'],
 'Zurück':['Back','رجع'],
 'PDF teilen':['Share PDF','شارك PDF'],
 'PDF + E-Mail':['PDF + Email','PDF + الإيميل'],
 'PDF + E-Mail öffnen':['PDF + open email','PDF + حل الإيميل'],
 'PDF herunterladen':['Download PDF','حمّل PDF'],
 'PDF erstellt.':['PDF created.','توجد PDF.'],
 'PDF konnte nicht erstellt werden.':['Could not create PDF.','ما قدرناش نوجدو PDF.'],
 'Keine Zähler für diese Auswahl.':['No meters for this selection.','ما كايناش عدادات فهاد الاختيار.'],
 'Bitte zuerst die Ablesungen mit der Cloud synchronisieren.':['Please sync readings with the cloud first.','تزامن القراءات مع السحابة أولاً.'],
 'Teilen nicht möglich. Bitte PDF herunterladen.':['Sharing unavailable. Please download the PDF.','المشاركة ما ممكنش. حمّل PDF.'],
 'Teilen nicht möglich. PDF heruntergeladen.':['Sharing unavailable. PDF downloaded.','المشاركة ما ممكنش. تحمّل PDF.'],
 'Bitte die PDF in der E-Mail anhängen.':['Please attach the PDF to your email.','زيد PDF فالإيميل.']
});
Object.assign(dictionary,{
 'Foto scannen':['Scan photo','سكانّي التصويرة'],
 'Zähler per Foto erfassen':['Record meter from photo','سجل العداد بالتصويرة'],
 'Keine freigegebenen Objekte.':['No assigned properties.','ما كايناش أماكن مخصصة.'],
 'Bitte auswählen':['Please select','اختار'],
 'Bitte ein freigegebenes Objekt auswählen.':['Choose an assigned property.','اختار مكان عندك فيه الصلاحية.'],
 'Fotografiere den Zähler so, dass Nummer und Anzeige gut lesbar sind. Die Erkennung schlägt Werte vor; du prüfst und speicherst sie.':['Take a clear photo of the number and display. OCR suggests values; check them before saving.','صور العداد باش الرقم والشاشة يبانوا مزيان. التطبيق يقترح القيم، ونتا راجعهم وسجلهم.'],
 'Manuell erfassen':['Enter manually','سجل بيدك'],
 'Foto wird gelesen …':['Reading photo …','كنقراو التصويرة …'],
 'Foto ist zu groß.':['Photo is too large.','التصويرة كبيرة بزاف.'],
 'Zählerstand prüfen':['Check meter reading','راجع قراءة العداد'],
 'Keine automatische Erkennung verfügbar. Du kannst alles manuell eingeben.':['Automatic recognition unavailable. Enter the details manually.','القراءة الأوتوماتيكية ما خداماش. تقدر تدخل المعلومات بيدك.'],
 'Zählernummer erkannt. Bitte Nummer, Zuordnung und Stand prüfen.':['Meter number recognized. Check number, meter and reading.','تعرفنا على الرقم. راجع الرقم والعداد والقراءة.'],
 'Keine eindeutige Zählerzuordnung. Bitte Zähler auswählen oder neu anlegen.':['No unique meter match. Choose a meter or create a new one.','ما عرفناش العداد بالضبط. اختارو ولا دير واحد جديد.'],
 'Zähler auswählen':['Choose meter','اختار العداد'],
 'Neuen Zähler anlegen':['Create new meter','زيد عداد جديد'],
 'Zählerbesitzer / Bezeichnung':['Meter owner / label','مول العداد / الاسم'],
 'Standort / Etage':['Location / floor','المكان / الطابق'],
 'Zählerart':['Meter type','نوع العداد'],
 'Einheit':['Unit','الوحدة'],
 'Erkannten Text anzeigen':['Show recognized text','بين النص اللي تقرا'],
 'Ich habe Zähler, Nummer und Stand kontrolliert.':['I checked the meter, number and reading.','راجعت العداد والرقم والقراءة.'],
 'Neues Foto':['New photo','تصويرة جديدة'],
 'Für diesen Monat ist bereits ein Stand gespeichert.':['A reading already exists for this month.','كاينة قراءة مسجلة فهاد الشهر.'],
 'Diese Zählernummer ist bereits einem anderen Zähler dieses Objekts zugeordnet.':['This serial is already linked to another meter at this property.','هاد الرقم مرتبط بعداد آخر فهاد المكان.'],
 'Für diesen Monat ist bereits ein Stand gespeichert. Möchtest du ihn aktualisieren?':['A reading already exists for this month. Update it?','كاينة قراءة مسجلة فهاد الشهر. تبدلها؟'],
 'Die Zählernummer ist anders. Zählerwechsel bestätigen?':['Meter number differs. Confirm meter replacement?','رقم العداد مختلف. تأكد بلي تبدل العداد؟'],
 'Bereits 4 Fotos vorhanden. Das letzte Foto ersetzen?':['There are already 4 photos. Replace the last photo?','كاينين 4 تصاور. تبدل التصويرة اللخرا؟']
});
Object.assign(dictionary,{
 'Ablesung löschen':['Delete reading','حيد القراءة'],
 'Ablesung löschen?':['Delete reading?','واش تحيد القراءة؟'],
 'Nur dieser Monatswert und die zugehörigen Fotos werden aus der Übersicht entfernt. Der Zähler und alle übrigen Monate bleiben erhalten.':['Only this monthly reading and its photos will be removed. The meter and all other months remain.','غادي تتحيد غير قراءة هاد الشهر والتصاور ديالها. العداد والشهور الخرين غادي يبقاو.'],
 'Für diesen Monat gibt es mehrere Ablesungen. Alle werden entfernt.':['There are multiple readings for this month. All will be removed.','كاينين بزاف ديال القراءات فهاد الشهر. كاملين غادي يتحيدو.'],
 'Die Daten haben sich geändert. Bitte erneut öffnen.':['The data changed. Please open again.','المعلومات تبدلات. عاود حل الصفحة.'],
 'Ablesung entfernt.':['Reading removed.','تحيدات القراءة.'],
 'Ohne Objekt':['No property','بلا مكان']
});
Object.assign(dictionary,{
 'Ansprechpartner':['Contact person','الشخص المسؤول'],
 'Keine E-Mail-Adresse hinterlegt':['No email address saved','ما كاينش إيميل مسجل'],
 'E-Mail schreiben':['Write email','كتب إيميل'],
 'E-Mail an Ansprechpartner':['Email contact person','إيميل للشخص المسؤول'],
 'Vorlage wechseln und bisherigen Entwurf ersetzen?':['Switch template and replace the current draft?','تبدل النموذج وتعوض المسودة الحالية؟'],
 'Vorlage (Deutsch)':['Template (German)','نموذج بالألمانية'],
 'Allgemeine Nachricht':['General message','رسالة عامة'],
 'Zählerstand übermitteln':['Send meter reading','صيفط قراءة العداد'],
 'Schadensmeldung':['Damage report','بلغ على ضرر'],
 'Eintrag auswählen':['Select entry','اختار التسجيل'],
 'Noch kein passender Eintrag vorhanden.':['No matching entry yet.','ما كاين حتى تسجيل مناسب دابا.'],
 'Empfänger':['Recipient','المستلم'],
 'Betreff':['Subject','الموضوع'],
 'Nachricht':['Message','الرسالة'],
 'Text kopieren':['Copy text','نسخ النص'],
 'E-Mail öffnen':['Open email','حل الإيميل'],
 'Fotos herunterladen und bei Bedarf in der E-Mail anhängen.':['Download photos and attach them to your email if needed.','نزّل التصاور وزيدهم فالإيميل إلا احتجتيهم.'],
 'Die Nachricht wird in deinem E-Mail-Programm geöffnet. Du entscheidest dort, ob du sie versendest.':['The draft opens in your email app. You decide whether to send it.','المسودة غادي تحلّ فتطبيق الإيميل. نتا اللي كتقرر واش تصيفطها.'],
 'E-Mail-Programm wird geöffnet.':['Opening your email app.','كنحلو تطبيق الإيميل.'],
 'E-Mail-Entwurf kopiert.':['Email draft copied.','تنْسخات مسودة الإيميل.'],
 'Empfänger, Betreff und Nachricht ausfüllen.':['Fill in recipient, subject and message.','عمر المستلم والموضوع والرسالة.'],
 'Kopieren nicht möglich. Markiere den Nachrichtentext manuell.':['Cannot copy. Select the message text manually.','ما قدرناش ننسخو النص. حدّدو بيدك.']
});
Object.assign(dictionary,{
 'Firmenlogo':['Company logo','لوغو الشركة'],
 'Firmenlogo zum Einsetzen':['Company logo to paste','لوغو الشركة للإلصاق'],
 'Hinweise & Zugang':['Notes & access','ملاحظات والدخول'],
 'Firmenlogo fehlt. Bitte in den Unternehmensdaten hinterlegen.':['Company logo missing. Add it in company settings.','لوغو الشركة ناقص. زيدو فمعلومات الشركة.'],
 'E-Mail öffnen & Logo kopieren':['Open email & copy logo','حل الإيميل ونسخ اللوغو'],
 'Logo wird kopiert. Im E-Mail-Programm am Ende der Signatur auf „Einsetzen“ tippen.':['The logo is copied. In your email app, tap Paste at the end of the signature.','غادي يتنسخ اللوغو. فالإيميل دير إلصاق فآخر التوقيع.'],
 'Logo kopiert. In der E-Mail am Ende der Signatur einsetzen.':['Logo copied. Paste at the end of your email signature.','تنسخ اللوغو. لصقو فآخر التوقيع ديال الإيميل.'],
 'Bild-Zwischenablage nicht verfügbar. Bitte Safari oder einen aktuellen Browser verwenden.':['Image clipboard unavailable. Use Safari or an up-to-date browser.','نسخ التصاور ما متاحش. استعمل Safari ولا متصفح محدّث.'],
 'Logo konnte nicht kopiert werden. Bitte Zwischenablage erlauben und erneut versuchen.':['Could not copy the logo. Allow clipboard access and try again.','ما قدرناش ننسخو اللوغو. سمح بالنسخ وعاود حاول.'],
 'E-Mail oder PDF konnte nicht geöffnet werden. Bitte erneut versuchen.':['Could not open email or PDF. Try again.','ما قدرناش نحلو الإيميل ولا PDF. عاود حاول.'],
 'Bitte Empfänger, Betreff, Nachricht und Firmenlogo prüfen.':['Check the recipient, subject, message and company logo.','راجع المستلم والموضوع والرسالة ولوغو الشركة.']
});
const text=(s)=>{const l=root.Workflow?.language?.();return root.Cloud?.canAdmin?.()||!l||l==='de'?s:dictionary[s]?.[l==='en'?0:1]||s;};
root.EmployeeText={text,dictionary};
})(window);
