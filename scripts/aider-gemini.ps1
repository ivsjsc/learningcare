param(
    [Parameter(ValueFromRemainingArguments=$true)]
    [string[]]$Args
)

aider --model gemini @Args
